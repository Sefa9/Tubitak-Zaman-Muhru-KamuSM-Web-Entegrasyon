import * as http from "http";
import * as https from "https";
import { createHash, pbkdf2Sync, randomBytes, createCipheriv } from "crypto";
import {
  DERElement,
  ASN1TagClass,
  ASN1Construction,
  ASN1UniversalType,
  ObjectIdentifier,
} from "asn1-ts";

export type HashAlgorithm = "SHA-256" | "SHA-512";

export interface TimestampConfig {
  tssAddress: string;
  tssAddressFallback: string;
  hashAlgorithm: HashAlgorithm;
  customerNo: string;
  customerPassword: string;
}

const HASH_NODE_ALG: Record<HashAlgorithm, string> = {
  "SHA-256": "sha256",
  "SHA-512": "sha512",
};

const HASH_OID: Record<HashAlgorithm, string> = {
  "SHA-256": "2.16.840.1.101.3.4.2.1",
  "SHA-512": "2.16.840.1.101.3.4.2.3",
};

const PBKDF2_ITERATIONS = 100;
const PBKDF2_SALT_LENGTH = 8;
const AES_IV_LENGTH = 16;
const AES_KEY_LENGTH = 32; // AES-256

function getConfig(): TimestampConfig {
  const tssAddress = process.env.ZAMANE_TSS_ADDRESS;
  const hashAlgorithm = process.env.ZAMANE_HASH_ALGORITHM as HashAlgorithm;
  const customerNo = process.env.ZAMANE_CUSTOMER_NO;
  const customerPassword = process.env.ZAMANE_CUSTOMER_PASSWORD;

  if (!tssAddress || !hashAlgorithm || !customerNo || !customerPassword) {
    const missing = [
      !tssAddress && "ZAMANE_TSS_ADDRESS",
      !hashAlgorithm && "ZAMANE_HASH_ALGORITHM",
      !customerNo && "ZAMANE_CUSTOMER_NO",
      !customerPassword && "ZAMANE_CUSTOMER_PASSWORD",
    ].filter(Boolean);
    throw new Error(`Eksik env degiskenleri: ${missing.join(", ")}. .env.local dosyasini kontrol edin.`);
  }

  const tssAddressFallback = process.env.ZAMANE_TSS_ADDRESS_FALLBACK
    || (tssAddress.includes("tzd.") ? tssAddress.replace("tzd.", "zd.") : tssAddress.replace("zd.", "tzd."));

  return { tssAddress, tssAddressFallback, hashAlgorithm, customerNo, customerPassword };
}

export interface TimestampResult {
  success: boolean;
  timestamp?: string;
  fileName?: string;
  hashHex: string;
  algorithm: HashAlgorithm;
  createdAt: string;
  rawResponseHex?: string;
  serverUsed?: string;
  error?: string;
  details?: string;
}

// ── Public API ──

export async function timestampFromBuffer(
  buffer: Buffer,
  fileName?: string,
): Promise<TimestampResult> {
  const config = getConfig();

  if (buffer.length === 0) {
    return {
      success: false,
      hashHex: "",
      algorithm: config.hashAlgorithm,
      createdAt: new Date().toISOString(),
      error: "Dosya bos (0 byte). Lutfen gecerli bir dosya yukleyin.",
    };
  }

  const hashHex = createHash(HASH_NODE_ALG[config.hashAlgorithm]).update(buffer).digest("hex");
  console.log(`[ts] fromBuffer: file=${fileName} size=${buffer.length}b hash=${hashHex}`);

  return sendTimestampRequest(hashHex, config, fileName);
}

export async function timestampFromHash(
  hashHex: string,
  fileName?: string,
): Promise<TimestampResult> {
  const config = getConfig();
  console.log(`[ts] fromHash: hash=${hashHex} len=${hashHex.length} file=${fileName}`);
  return sendTimestampRequest(hashHex, config, fileName);
}

// ── ESYAReqEx: KamuSM custom auth token ──
// Java MA3 API uses a custom "identity" HTTP header containing a DER-encoded
// ESYAReqEx structure. The file hash is encrypted with AES-256-CBC using a key
// derived from the customer password via PBKDF2-HMAC-SHA256.

function buildIdentityToken(
  customerNo: string,
  customerPassword: string,
  hashData: Buffer,
): string {
  const salt = randomBytes(PBKDF2_SALT_LENGTH);
  const iv = randomBytes(AES_IV_LENGTH);

  const key = pbkdf2Sync(
    customerPassword,
    salt,
    PBKDF2_ITERATIONS,
    AES_KEY_LENGTH,
    "sha256",
  );

  const cipher = createCipheriv("aes-256-cbc", key, iv);
  const encrypted = Buffer.concat([cipher.update(hashData), cipher.final()]);

  // ESYAReqEx ::= SEQUENCE {
  //   userid                   INTEGER,
  //   salt                     OCTET STRING,
  //   iterationCount           INTEGER,
  //   iv                       OCTET STRING,
  //   encryptedMessageImprint  OCTET STRING
  // }
  const root = new DERElement();
  root.tagClass = ASN1TagClass.universal;
  root.construction = ASN1Construction.constructed;
  root.tagNumber = ASN1UniversalType.sequence;

  const useridEl = new DERElement();
  useridEl.tagNumber = ASN1UniversalType.integer;
  useridEl.integer = BigInt(customerNo);

  const saltEl = new DERElement();
  saltEl.tagNumber = ASN1UniversalType.octetString;
  saltEl.octetString = new Uint8Array(salt);

  const iterEl = new DERElement();
  iterEl.tagNumber = ASN1UniversalType.integer;
  iterEl.integer = BigInt(PBKDF2_ITERATIONS);

  const ivEl = new DERElement();
  ivEl.tagNumber = ASN1UniversalType.octetString;
  ivEl.octetString = new Uint8Array(iv);

  const encEl = new DERElement();
  encEl.tagNumber = ASN1UniversalType.octetString;
  encEl.octetString = new Uint8Array(encrypted);

  root.sequence = [useridEl, saltEl, iterEl, ivEl, encEl];

  const derBytes = Buffer.from(root.toBytes());

  // Java uses BigInteger(derBytes).toString(16) for hex conversion
  // This is equivalent to converting to hex and stripping leading zeros
  let hex = derBytes.toString("hex");
  hex = hex.replace(/^0+/, "") || "0";

  return hex;
}

// ── Core TSA request with retry across servers ──

async function sendTimestampRequest(
  hashHex: string,
  config: TimestampConfig,
  fileName?: string,
): Promise<TimestampResult> {
  const tsReqPayload = buildTSRequest(config.hashAlgorithm, hashHex);
  const hashData = Buffer.from(hashHex, "hex");
  console.log(`[ts] TSReq payload: ${tsReqPayload.length} bytes`);

  const servers = [config.tssAddress, config.tssAddressFallback];
  const errors: string[] = [];

  for (const server of servers) {
    // Strategy 1: KamuSM ESYAReqEx identity header (the correct protocol)
    try {
      const identityToken = buildIdentityToken(config.customerNo, config.customerPassword, hashData);
      console.log(`[ts] Trying ${server} with ESYAReqEx identity (${identityToken.length} hex chars)...`);
      const resp = await tsaHttpPost(server, tsReqPayload, { identity: identityToken }, 15000);
      console.log(`[ts] Response from ${server}: ${resp.length} bytes`);
      const result = buildSuccess(resp, hashHex, config.hashAlgorithm, fileName, server);
      if (result.success) return result;
      // TSA rejected — log and try next
      console.warn(`[ts] ${server} ESYAReqEx rejected: ${result.error}`);
      errors.push(`${server} (ESYAReqEx): TSA rejected: ${result.error}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[ts] ${server} ESYAReqEx failed: ${msg}`);
      errors.push(`${server} (ESYAReqEx): ${msg}`);
    }

    // Strategy 2: Basic Auth fallback
    try {
      console.log(`[ts] Trying ${server} with Basic Auth...`);
      const auth = Buffer.from(`${config.customerNo}:${config.customerPassword}`).toString("base64");
      const resp = await tsaHttpPost(server, tsReqPayload, { Authorization: `Basic ${auth}` }, 10000);
      console.log(`[ts] Response from ${server}: ${resp.length} bytes`);
      const result = buildSuccess(resp, hashHex, config.hashAlgorithm, fileName, server);
      if (result.success) return result;
      console.warn(`[ts] ${server} BasicAuth rejected: ${result.error}`);
      errors.push(`${server} (BasicAuth): TSA rejected: ${result.error}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[ts] ${server} Basic Auth failed: ${msg}`);
      errors.push(`${server} (BasicAuth): ${msg}`);
    }
  }

  // All strategies failed — diagnose
  const allErrors = errors.join("\n");
  const isAllConnReset = errors.every((e) =>
    e.includes("ECONNRESET") || e.includes("ECONNREFUSED") || e.includes("ETIMEDOUT"),
  );
  const hasAuthFailure = allErrors.includes("dogrulama basarisiz") || allErrors.includes("Result :-1");
  const hasHttp500 = allErrors.includes("HTTP 500");

  let userMessage: string;
  if (hasAuthFailure || hasHttp500) {
    userMessage =
      "Kimlik dogrulamasi basarisiz. " +
      "ZAMANE_CUSTOMER_NO ve ZAMANE_CUSTOMER_PASSWORD degerlerini kontrol edin. " +
      "Hesabinizin aktif ve kredi yeterli oldugundan emin olun. " +
      "Destek: bilgi@kamusm.gov.tr / 444 5 576";
  } else if (isAllConnReset) {
    userMessage =
      "KamuSM Zaman Damgasi sunucularina baglanilamiyor. " +
      "Sunucular bakim/guncelleme nedeniyle gecici olarak kapali olabilir. " +
      "Lutfen daha sonra tekrar deneyin veya KamuSM ile iletisime gecin: 444 5 576";
  } else {
    userMessage = "Zaman damgasi alinamadi.";
  }

  return {
    success: false,
    hashHex,
    algorithm: config.hashAlgorithm,
    createdAt: new Date().toISOString(),
    error: userMessage,
    details: allErrors,
  };
}

function buildSuccess(
  resp: Buffer,
  hashHex: string,
  algorithm: HashAlgorithm,
  fileName: string | undefined,
  serverUsed: string,
): TimestampResult {
  // Check TimeStampResp status (first INTEGER in the response)
  const rejection = checkTsResponseStatus(resp);
  if (rejection) {
    return {
      success: false,
      hashHex,
      algorithm,
      createdAt: new Date().toISOString(),
      rawResponseHex: resp.toString("hex"),
      serverUsed,
      error: rejection,
    };
  }

  return {
    success: true,
    timestamp: resp.toString("base64"),
    fileName,
    hashHex,
    algorithm,
    createdAt: new Date().toISOString(),
    rawResponseHex: resp.toString("hex"),
    serverUsed,
  };
}

function checkTsResponseStatus(resp: Buffer): string | null {
  try {
    const root = new DERElement();
    root.fromBytes(resp);
    const kids = root.sequence as unknown as DERElement[];
    if (!kids || kids.length < 1) return null;

    // PKIStatusInfo is the first element
    const statusInfo = kids[0];
    const statusKids = statusInfo.sequence as unknown as DERElement[];
    if (!statusKids || statusKids.length < 1) return null;

    const statusValue = Number(statusKids[0].integer);
    if (statusValue === 0 || statusValue === 1) return null; // granted or grantedWithMods

    // Extract error message
    let errorMsg = `TSA rejected (status=${statusValue})`;
    if (statusKids.length >= 2) {
      try {
        const freeText = statusKids[1].sequence as unknown as DERElement[];
        if (freeText && freeText.length > 0) {
          errorMsg = freeText.map((el) => {
            try { return el.utf8String; } catch { return ""; }
          }).filter(Boolean).join("; ") || errorMsg;
        }
      } catch { /* fallback to default message */ }
    }

    console.log(`[ts] TSA rejection: status=${statusValue} msg="${errorMsg}"`);
    return errorMsg;
  } catch {
    return null;
  }
}

// ── HTTP POST to TSA ──

function tsaHttpPost(
  url: string,
  body: Buffer,
  extraHeaders: Record<string, string> = {},
  timeoutMs = 10000,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const protocol = parsedUrl.protocol === "https:" ? https : http;

    const headers: Record<string, string | number> = {
      "Content-Type": "application/timestamp-query",
      "Content-Length": body.length,
      "User-Agent": "UEKAE TSS Client",
      ...extraHeaders,
    };

    const req = protocol.request(url, { method: "POST", headers, timeout: timeoutMs }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => {
        const result = Buffer.concat(chunks);
        console.log(`[ts][http] ${url} -> ${res.statusCode} (${result.length}b)`);

        if (res.statusCode && res.statusCode >= 400) {
          const bodyText = result.toString("utf-8").slice(0, 500);
          console.log(`[ts][http] Error body: ${bodyText}`);
          reject(new Error(`HTTP ${res.statusCode}: ${bodyText}`));
          return;
        }

        if (result.length === 0) {
          reject(new Error("Sunucu bos yanit dondu (0 byte)"));
          return;
        }

        resolve(result);
      });
    });

    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`Baglanti zaman asimina ugradi (${timeoutMs}ms)`));
    });

    req.on("error", (error) => reject(error));

    req.write(body);
    req.end();
  });
}

// ── Build RFC 3161 TimeStampReq ASN.1 ──

function buildTSRequest(algorithm: HashAlgorithm, hashHex: string): Buffer {
  const hashBytes = Buffer.from(hashHex, "hex");
  const oidParts = HASH_OID[algorithm].split(".").map((s) => parseInt(s, 10));

  const root = new DERElement();
  root.tagClass = ASN1TagClass.universal;
  root.construction = ASN1Construction.constructed;
  root.tagNumber = ASN1UniversalType.sequence;

  const version = new DERElement();
  version.tagNumber = ASN1UniversalType.integer;
  version.integer = 1;

  const miSeq = new DERElement();
  miSeq.tagClass = ASN1TagClass.universal;
  miSeq.construction = ASN1Construction.constructed;
  miSeq.tagNumber = ASN1UniversalType.sequence;

  const algSeq = new DERElement();
  algSeq.tagClass = ASN1TagClass.universal;
  algSeq.construction = ASN1Construction.constructed;
  algSeq.tagNumber = ASN1UniversalType.sequence;

  const algOid = new DERElement();
  algOid.tagNumber = ASN1UniversalType.objectIdentifier;
  algOid.objectIdentifier = new ObjectIdentifier(oidParts);

  const nullEl = new DERElement();
  nullEl.tagNumber = ASN1UniversalType.nill;

  algSeq.sequence = [algOid, nullEl];

  const hashEl = new DERElement();
  hashEl.tagNumber = ASN1UniversalType.octetString;
  hashEl.octetString = new Uint8Array(hashBytes);

  miSeq.sequence = [algSeq, hashEl];

  const randomNonce = randomBytes(8);
  const nonceHex = randomNonce.toString("hex");
  const nonce = new DERElement();
  nonce.tagNumber = ASN1UniversalType.integer;
  nonce.integer = BigInt("0x" + nonceHex);

  const certReq = new DERElement();
  certReq.tagNumber = ASN1UniversalType.boolean;
  certReq.boolean = true;

  root.sequence = [version, miSeq, nonce, certReq];

  return Buffer.from(root.toBytes());
}
