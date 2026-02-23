import { NextRequest, NextResponse } from "next/server";
import { timestampFromBuffer, timestampFromHash } from "@/lib/timestamp";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const rid = Math.random().toString(36).slice(2, 8);
  const contentType = request.headers.get("content-type") || "";

  console.log(`\n[api/ts][${rid}] ─── NEW REQUEST ─── Content-Type: ${contentType.split(";")[0]}`);

  try {
    if (contentType.includes("multipart/form-data")) {
      return handleFileUpload(request, rid);
    }
    if (contentType.includes("application/json")) {
      return handleHashRequest(request, rid);
    }
    return NextResponse.json(
      { error: "Desteklenmeyen Content-Type. multipart/form-data veya application/json kullanin." },
      { status: 400 },
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`[api/ts][${rid}] UNHANDLED: ${msg}`);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

async function handleFileUpload(request: NextRequest, rid: string) {
  const formData = await request.formData();
  const file = formData.get("file");

  if (!file || !(file instanceof File)) {
    return NextResponse.json(
      { error: "Dosya bulunamadi. Form verisinde 'file' alani gonderin." },
      { status: 400 },
    );
  }

  console.log(`[api/ts][${rid}] File: ${file.name} (${file.size}b, ${file.type})`);

  if (file.size === 0) {
    return NextResponse.json(
      { error: "Dosya bos (0 byte). Lutfen gecerli bir dosya yukleyin." },
      { status: 400 },
    );
  }

  if (file.size > 100 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Dosya cok buyuk (max 100MB). Zaman damgasi icin dosya hash'i yeterlidir." },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const result = await timestampFromBuffer(buffer, file.name);

  console.log(`[api/ts][${rid}] Result: success=${result.success} server=${result.serverUsed || "none"}`);

  if (!result.success) {
    return NextResponse.json(
      {
        error: result.error,
        details: result.details,
        serverUsed: result.serverUsed,
        rawResponseHex: result.rawResponseHex,
      },
      { status: 502 },
    );
  }

  return NextResponse.json(result);
}

async function handleHashRequest(request: NextRequest, rid: string) {
  const body = await request.json();
  const { hash, fileName } = body;

  if (!hash || typeof hash !== "string") {
    return NextResponse.json(
      { error: "Eksik 'hash' alani. Hex-encoded hash string gonderin." },
      { status: 400 },
    );
  }

  if (!/^[0-9a-fA-F]+$/.test(hash)) {
    return NextResponse.json(
      { error: "Gecersiz hash formati. Hex string olmali." },
      { status: 400 },
    );
  }

  const expectedLen = hash.length;
  if (expectedLen !== 64 && expectedLen !== 128) {
    return NextResponse.json(
      { error: `Beklenmeyen hash uzunlugu: ${expectedLen} hex karakter. SHA-256 icin 64, SHA-512 icin 128 olmali.` },
      { status: 400 },
    );
  }

  console.log(`[api/ts][${rid}] Hash: ${hash.slice(0, 16)}... (${expectedLen / 2}b) file=${fileName}`);

  const result = await timestampFromHash(hash, fileName);

  console.log(`[api/ts][${rid}] Result: success=${result.success} server=${result.serverUsed || "none"}`);

  if (!result.success) {
    return NextResponse.json(
      {
        error: result.error,
        details: result.details,
        serverUsed: result.serverUsed,
        rawResponseHex: result.rawResponseHex,
      },
      { status: 502 },
    );
  }

  return NextResponse.json(result);
}
