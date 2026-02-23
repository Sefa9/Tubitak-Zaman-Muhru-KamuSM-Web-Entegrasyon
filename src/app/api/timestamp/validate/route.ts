import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import {
  BERElement,
  ASN1TagClass,
  ASN1Construction,
  ASN1UniversalType,
} from "asn1-ts";

export const runtime = "nodejs";

interface ValidationResult {
  valid: boolean;
  format?: string;
  status?: string;
  statusText?: string;
  serialNumber?: string;
  generationTime?: string;
  hashAlgorithmOid?: string;
  hashAlgorithmName?: string;
  messageImprintHex?: string;
  policyOid?: string;
  rawStructure?: string;
  error?: string;
  logs?: string[];
}

const OID_NAMES: Record<string, string> = {
  "2.16.840.1.101.3.4.2.1": "SHA-256",
  "2.16.840.1.101.3.4.2.3": "SHA-512",
  "2.16.840.1.101.3.4.2.2": "SHA-384",
  "1.3.14.3.2.26": "SHA-1",
  "1.2.840.113549.1.1.1": "RSA",
  "1.2.840.113549.1.1.11": "SHA256withRSA",
  "1.2.840.113549.1.1.12": "SHA384withRSA",
  "1.2.840.113549.1.1.13": "SHA512withRSA",
  "1.2.840.10045.4.3.3": "ECDSA-with-SHA384",
  "1.2.840.113549.1.9.16.1.4": "id-smime-ct-TSTInfo",
  "1.2.840.113549.1.7.2": "id-signedData",
};

// ── ASN.1 helpers ──

function tagName(el: BERElement): string {
  const cons =
    el.construction === ASN1Construction.constructed
      ? "CONSTRUCTED"
      : "PRIMITIVE";

  if (el.tagClass === ASN1TagClass.universal) {
    const typeNames: Record<number, string> = {
      1: "BOOLEAN", 2: "INTEGER", 3: "BIT_STRING", 4: "OCTET_STRING",
      5: "NULL", 6: "OID", 12: "UTF8STRING", 16: "SEQUENCE", 17: "SET",
      19: "PRINTABLE_STRING", 22: "IA5_STRING", 23: "UTC_TIME",
      24: "GENERALIZED_TIME",
    };
    return `${typeNames[el.tagNumber] || `TAG(${el.tagNumber})`}[${cons}]`;
  }

  const classNames = ["UNIVERSAL", "APPLICATION", "CONTEXT", "PRIVATE"];
  return `${classNames[el.tagClass] || `CLASS(${el.tagClass})`}[${el.tagNumber}][${cons}]`;
}

function hexPreview(buf: Uint8Array | Buffer, maxBytes = 32): string {
  const hex = Buffer.from(buf).subarray(0, maxBytes).toString("hex");
  return buf.length > maxBytes ? `${hex}... (${buf.length} bytes total)` : hex;
}

function safeOid(el: BERElement): string | null {
  try {
    if (el.tagClass === ASN1TagClass.universal && el.tagNumber === ASN1UniversalType.objectIdentifier)
      return el.objectIdentifier.toString();
  } catch { /* skip */ }
  return null;
}

function safeInt(el: BERElement): bigint | null {
  try {
    if (el.tagClass === ASN1TagClass.universal && el.tagNumber === ASN1UniversalType.integer) {
      const v = el.integer;
      return typeof v === "bigint" ? v : BigInt(v);
    }
  } catch { /* skip */ }
  return null;
}

function safeOctets(el: BERElement): Uint8Array | null {
  try {
    if (el.tagClass === ASN1TagClass.universal && el.tagNumber === ASN1UniversalType.octetString)
      return el.octetString;
  } catch { /* skip */ }
  return null;
}

function safeKids(el: BERElement): BERElement[] | null {
  try {
    if (el.construction === ASN1Construction.constructed)
      return el.sequence as unknown as BERElement[];
  } catch { /* skip */ }
  return null;
}

function safeGenTime(el: BERElement): Date | null {
  try {
    if (el.tagClass === ASN1TagClass.universal && el.tagNumber === ASN1UniversalType.generalizedTime)
      return el.generalizedTime;
  } catch { /* skip */ }
  return null;
}

function dumpStructure(el: BERElement, depth = 0, maxDepth = 6, lines: string[] = []): string[] {
  const indent = "  ".repeat(depth);
  let extra = "";
  const oid = safeOid(el);
  if (oid) extra = ` = ${oid}${OID_NAMES[oid] ? ` (${OID_NAMES[oid]})` : ""}`;
  const iv = safeInt(el);
  if (iv !== null) extra = ` = ${iv}`;
  const gt = safeGenTime(el);
  if (gt) extra = ` = ${gt.toISOString()}`;
  const vlen = el.construction === ASN1Construction.primitive ? el.value.length : -1;
  lines.push(`${indent}${tagName(el)}${vlen >= 0 ? ` (${vlen}b)` : ""}${extra}`);
  if (depth < maxDepth) {
    const kids = safeKids(el);
    if (kids) for (const k of kids) dumpStructure(k, depth + 1, maxDepth, lines);
  }
  return lines;
}

// ── Route handler ──

export async function POST(request: NextRequest) {
  const rid = Math.random().toString(36).slice(2, 8);
  console.log(`\n[validate][${rid}] ─── NEW VALIDATION REQUEST ───`);

  try {
    const body = await request.json();
    const { timestamp, hash, fileBase64 } = body;

    console.log(`[validate][${rid}] Input: ts=${timestamp ? `${timestamp.length}ch` : "missing"} hash=${hash || "none"} file=${fileBase64 ? `${fileBase64.length}ch` : "none"}`);

    if (!timestamp) {
      return NextResponse.json({ error: "Missing 'timestamp' field (base64)." }, { status: 400 });
    }

    const tsBuffer = Buffer.from(timestamp, "base64");
    console.log(`[validate][${rid}] Decoded: ${tsBuffer.length} bytes | ${hexPreview(tsBuffer, 32)}`);

    const result = parseTimestamp(tsBuffer, rid, hash, fileBase64);
    console.log(`[validate][${rid}] Result: valid=${result.valid} status=${result.status} error=${result.error || "none"}`);

    return NextResponse.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`[validate][${rid}] UNHANDLED: ${msg}`);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// ── Main parser ──

function parseTimestamp(
  tsBuffer: Buffer,
  rid: string,
  originalHashHex?: string,
  fileBase64?: string,
): ValidationResult {
  const logs: string[] = [];
  const log = (msg: string) => {
    logs.push(msg);
    console.log(`[validate][${rid}] ${msg}`);
  };

  try {
    log("Step 1: Parsing BER...");
    const root = new BERElement();
    root.fromBytes(tsBuffer);
    log(`  Root: ${tagName(root)}`);

    const structLines = dumpStructure(root);
    log("  ASN.1 tree:");
    for (const l of structLines) log(`    ${l}`);

    const rootKids = safeKids(root);
    if (!rootKids || rootKids.length < 1) {
      return fail("Root is not a valid SEQUENCE", logs, structLines);
    }

    // ── Detect format ──
    // .zd files from Zamane/KamuSM are raw ContentInfo (first child is OID)
    // API responses are TimeStampResp (first child is SEQUENCE = PKIStatusInfo)
    const firstChildOid = safeOid(rootKids[0]);
    const isRawContentInfo = firstChildOid === "1.2.840.113549.1.7.2";

    let signedDataKids: BERElement[];
    let statusName = "n/a";

    if (isRawContentInfo) {
      // ── FORMAT A: Raw ContentInfo (.zd file) ──
      log("Step 2: Detected RAW ContentInfo (.zd file format)");
      log(`  ContentType OID: ${firstChildOid} (${OID_NAMES[firstChildOid!] || "unknown"})`);

      const sdKids = extractSignedDataChildren(rootKids, log);
      if (!sdKids) return fail("Cannot extract SignedData from ContentInfo", logs, structLines);
      signedDataKids = sdKids;
      statusName = "granted (raw token)";

    } else {
      // ── FORMAT B: TimeStampResp (API response with PKIStatusInfo) ──
      log("Step 2: Detected TimeStampResp format");

      const statusInfo = rootKids[0];
      log(`  PKIStatusInfo: ${tagName(statusInfo)}`);

      let statusValue: bigint | null = null;
      const statusKids = safeKids(statusInfo);
      if (statusKids && statusKids.length >= 1) {
        statusValue = safeInt(statusKids[0]);
      } else {
        statusValue = safeInt(statusInfo);
      }
      log(`  Status value: ${statusValue}`);

      const STATUS_MAP: Record<string, string> = {
        "0": "granted", "1": "grantedWithMods", "2": "rejection",
        "3": "waiting", "4": "revocationWarning", "5": "revocationNotification",
      };
      statusName = statusValue !== null
        ? STATUS_MAP[statusValue.toString()] || `unknown(${statusValue})`
        : "unparseable";
      log(`  Status: ${statusName}`);

      if (statusValue !== null && statusValue !== 0n && statusValue !== 1n) {
        return {
          valid: false, format: "TimeStampResp", status: statusName,
          statusText: `TSA rejected: ${statusName} (${statusValue})`,
          error: `Timestamp not granted: ${statusName}`,
          logs, rawStructure: structLines.join("\n"),
        };
      }

      if (rootKids.length < 2) {
        return fail("No TimeStampToken in response", logs, structLines);
      }

      const contentInfo = rootKids[1];
      const ciKids = safeKids(contentInfo);
      if (!ciKids || ciKids.length < 2) {
        return fail(`ContentInfo has ${ciKids?.length ?? 0} children, expected >=2`, logs, structLines);
      }

      const sdKids = extractSignedDataChildren(ciKids, log);
      if (!sdKids) return fail("Cannot extract SignedData from ContentInfo", logs, structLines);
      signedDataKids = sdKids;
    }

    // ── Step 3: Find TSTInfo in EncapsulatedContentInfo ──
    log("Step 3: Searching for TSTInfo in SignedData...");
    log(`  SignedData has ${signedDataKids.length} children`);

    let tstInfoBytes: Uint8Array | null = null;

    for (let i = 0; i < signedDataKids.length; i++) {
      const child = signedDataKids[i];
      const kids = safeKids(child);
      if (!kids || kids.length < 2) continue;

      const oid = safeOid(kids[0]);
      if (!oid) continue;

      log(`  [${i}] OID: ${oid} (${OID_NAMES[oid] || "?"})`);

      if (oid === "1.2.840.113549.1.9.16.1.4") {
        log("  >>> Found id-smime-ct-TSTInfo!");
        tstInfoBytes = extractOctetContent(kids[1], log);
      }
    }

    // ── Step 4: Parse TSTInfo fields ──
    log("Step 4: Parsing TSTInfo...");
    let serialNumber: string | undefined;
    let generationTime: string | undefined;
    let hashAlgOid: string | undefined;
    let hashAlgName: string | undefined;
    let messageImprintHex: string | undefined;
    let policyOid: string | undefined;

    if (!tstInfoBytes) {
      log("  WARNING: TSTInfo not found");
    } else {
      log(`  TSTInfo raw: ${hexPreview(tstInfoBytes, 48)}`);
      try {
        const tstEl = new BERElement();
        tstEl.fromBytes(tstInfoBytes);
        const tstSeq = safeKids(tstEl);

        if (tstSeq) {
          log(`  TSTInfo has ${tstSeq.length} fields:`);
          for (let i = 0; i < tstSeq.length; i++) log(`    [${i}] ${tagName(tstSeq[i])}`);

          // TSTInfo ::= SEQUENCE {
          //   version         INTEGER { v1(1) },
          //   policy          TSAPolicyId,
          //   messageImprint  MessageImprint,
          //   serialNumber    INTEGER,
          //   genTime         GeneralizedTime,
          //   accuracy        Accuracy OPTIONAL,
          //   ordering        BOOLEAN OPTIONAL,
          //   nonce           INTEGER OPTIONAL,
          //   tsa             [0] GeneralName OPTIONAL,
          //   extensions      [1] Extensions OPTIONAL }

          if (tstSeq.length >= 1) log(`  version: ${safeInt(tstSeq[0])}`);

          if (tstSeq.length >= 2) {
            policyOid = safeOid(tstSeq[1]) || undefined;
            log(`  policy: ${policyOid}`);
          }

          if (tstSeq.length >= 3) {
            const mi = safeKids(tstSeq[2]);
            if (mi && mi.length >= 2) {
              const algKids = safeKids(mi[0]);
              if (algKids && algKids.length >= 1) {
                hashAlgOid = safeOid(algKids[0]) || undefined;
                hashAlgName = hashAlgOid ? (OID_NAMES[hashAlgOid] || hashAlgOid) : undefined;
                log(`  hashAlgorithm: ${hashAlgOid} (${hashAlgName})`);
              }
              const ho = safeOctets(mi[1]);
              if (ho) {
                messageImprintHex = Buffer.from(ho).toString("hex");
                log(`  messageImprint: ${messageImprintHex}`);
              }
            }
          }

          if (tstSeq.length >= 4) {
            const sn = safeInt(tstSeq[3]);
            if (sn !== null) { serialNumber = sn.toString(); log(`  serialNumber: ${serialNumber}`); }
          }

          if (tstSeq.length >= 5) {
            const gt = safeGenTime(tstSeq[4]);
            if (gt) { generationTime = gt.toISOString(); log(`  genTime: ${generationTime}`); }
          }
        }
      } catch (e) {
        log(`  ERROR parsing TSTInfo: ${e instanceof Error ? e.message : e}`);
      }
    }

    // ── Step 5: Hash comparison ──
    log("Step 5: Hash comparison...");
    let hashMatch: boolean | undefined;

    if (originalHashHex && messageImprintHex) {
      hashMatch = originalHashHex.toLowerCase() === messageImprintHex.toLowerCase();
      log(`  Provided hash:    ${originalHashHex.toLowerCase()}`);
      log(`  Token imprint:    ${messageImprintHex.toLowerCase()}`);
      log(`  Match: ${hashMatch}`);
    }

    if (fileBase64 && messageImprintHex && hashAlgOid) {
      log("  Computing file hash...");
      const fb = Buffer.from(fileBase64, "base64");
      const algo = hashAlgOid === "2.16.840.1.101.3.4.2.1" ? "sha256"
                 : hashAlgOid === "2.16.840.1.101.3.4.2.3" ? "sha512"
                 : hashAlgOid === "2.16.840.1.101.3.4.2.2" ? "sha384"
                 : "sha256";
      const computed = createHash(algo).update(fb).digest("hex");
      hashMatch = computed.toLowerCase() === messageImprintHex.toLowerCase();
      log(`  File hash (${algo}): ${computed}`);
      log(`  Token imprint:       ${messageImprintHex}`);
      log(`  Match: ${hashMatch}`);
    }

    log("─── VALIDATION COMPLETE ───");

    return {
      valid: hashMatch !== false,
      format: isRawContentInfo ? "Raw ContentInfo (.zd)" : "TimeStampResp",
      status: statusName,
      serialNumber, generationTime,
      hashAlgorithmOid: hashAlgOid,
      hashAlgorithmName: hashAlgName,
      messageImprintHex, policyOid,
      rawStructure: structLines.join("\n"),
      logs,
      ...(hashMatch !== undefined && {
        error: hashMatch ? undefined : "Hash mismatch: dosya zaman damgasi ile eslesmedi",
      }),
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log(`FATAL: ${msg}`);
    if (error instanceof Error && error.stack) log(`Stack: ${error.stack}`);
    return { valid: false, error: `Failed to parse: ${msg}`, logs };
  }
}

// ── Helpers ──

function extractSignedDataChildren(
  ciKids: BERElement[],
  log: (msg: string) => void,
): BERElement[] | null {
  // ciKids = [OID(id-signedData), [0] EXPLICIT SignedData]
  if (ciKids.length < 2) {
    log("  ContentInfo has < 2 children");
    return null;
  }

  const wrapper = ciKids[1];
  log(`  SignedData wrapper: ${tagName(wrapper)}`);

  let sdKids = safeKids(wrapper);

  // Unwrap [0] EXPLICIT if needed
  if (wrapper.tagClass === ASN1TagClass.context && sdKids && sdKids.length >= 1) {
    const inner = sdKids[0];
    if (inner.construction === ASN1Construction.constructed) {
      log(`  Unwrapping CONTEXT[0] -> ${tagName(inner)}`);
      sdKids = safeKids(inner);
    }
  }

  if (!sdKids) {
    log("  ERROR: Cannot decompose SignedData");
    return null;
  }

  log(`  SignedData has ${sdKids.length} children`);
  return sdKids;
}

function extractOctetContent(
  el: BERElement,
  log: (msg: string) => void,
): Uint8Array | null {
  log(`  eContent element: ${tagName(el)}`);

  // Direct OCTET STRING
  const direct = safeOctets(el);
  if (direct) {
    log(`  Direct OCTET_STRING: ${direct.length} bytes`);
    return direct;
  }

  // Wrapped in CONTEXT [0]
  const kids = safeKids(el);
  if (kids) {
    for (const k of kids) {
      const oct = safeOctets(k);
      if (oct) {
        log(`  Found OCTET_STRING inside ${tagName(el)}: ${oct.length} bytes`);
        return oct;
      }
    }
  }

  // Fallback: raw value
  if (el.value.length > 0) {
    log(`  Fallback to raw value: ${el.value.length} bytes`);
    return el.value;
  }

  log("  WARNING: No octet content found");
  return null;
}

function fail(msg: string, logs: string[], structLines: string[]): ValidationResult {
  logs.push(`ERROR: ${msg}`);
  return { valid: false, error: msg, logs, rawStructure: structLines.join("\n") };
}
