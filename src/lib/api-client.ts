export interface TimestampResponse {
  success: boolean;
  timestamp?: string;
  fileName?: string;
  hashHex: string;
  algorithm: string;
  createdAt: string;
  rawResponseHex?: string;
  serverUsed?: string;
  error?: string;
  details?: string;
}

export interface ValidationResponse {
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

export async function requestTimestampForFile(
  file: File
): Promise<TimestampResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch("/api/timestamp", {
    method: "POST",
    body: formData,
  });

  const data = await res.json().catch(() => ({ error: "Ag hatasi" }));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    (err as Error & { details?: string }).details = data.details;
    throw err;
  }

  return data;
}

export async function requestTimestampForHash(
  hash: string,
  fileName?: string
): Promise<TimestampResponse> {
  const res = await fetch("/api/timestamp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hash, fileName }),
  });

  const data = await res.json().catch(() => ({ error: "Ag hatasi" }));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    (err as Error & { details?: string }).details = data.details;
    throw err;
  }

  return data;
}

export async function validateTimestamp(
  timestamp: string,
  hash?: string,
  fileBase64?: string
): Promise<ValidationResponse> {
  const res = await fetch("/api/timestamp/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ timestamp, hash, fileBase64 }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Network error" }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }

  return res.json();
}
