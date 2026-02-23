import { NextResponse } from "next/server";
import * as http from "http";
import * as https from "https";

export const runtime = "nodejs";

interface ServerCheckResult {
  url: string;
  status: "reachable" | "unreachable" | "error";
  responseTimeMs: number;
  httpStatus?: number;
  error?: string;
}

async function checkServer(url: string, timeoutMs = 5000): Promise<ServerCheckResult> {
  const start = Date.now();

  return new Promise((resolve) => {
    try {
      const parsedUrl = new URL(url);
      const protocol = parsedUrl.protocol === "https:" ? https : http;

      // TSA servers reject HEAD/GET; use POST with dummy body to test connectivity
      const dummyBody = Buffer.from([0x30, 0x03, 0x02, 0x01, 0x01]);
      const req = protocol.request(
        url,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/timestamp-query",
            "Content-Length": dummyBody.length,
          },
          timeout: timeoutMs,
        },
        (res) => {
          // Any HTTP response (even 4xx/5xx) means server is reachable
          const chunks: Buffer[] = [];
          res.on("data", (c: Buffer) => chunks.push(c));
          res.on("end", () => {
            const body = Buffer.concat(chunks).toString("utf-8").slice(0, 200);
            resolve({
              url,
              status: "reachable",
              responseTimeMs: Date.now() - start,
              httpStatus: res.statusCode,
              error: res.statusCode && res.statusCode >= 400 ? body : undefined,
            });
          });
        },
      );

      req.on("timeout", () => {
        req.destroy();
        resolve({
          url,
          status: "unreachable",
          responseTimeMs: Date.now() - start,
          error: `Timeout (${timeoutMs}ms)`,
        });
      });

      req.on("error", (err) => {
        const elapsed = Date.now() - start;
        const errorName = err.message;
        const isConnIssue = errorName.includes("ECONNRESET") || errorName.includes("ECONNREFUSED");
        resolve({
          url,
          status: isConnIssue ? "unreachable" : "error",
          responseTimeMs: elapsed,
          error: errorName,
        });
      });

      req.write(dummyBody);
      req.end();
    } catch (err) {
      resolve({
        url,
        status: "error",
        responseTimeMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

export async function GET() {
  const primary = process.env.ZAMANE_TSS_ADDRESS || "http://tzd.kamusm.gov.tr";
  const fallback = process.env.ZAMANE_TSS_ADDRESS_FALLBACK || "http://zd.kamusm.gov.tr";

  const [primaryResult, fallbackResult] = await Promise.all([
    checkServer(primary),
    checkServer(fallback),
  ]);

  const hasCustomer = !!(process.env.ZAMANE_CUSTOMER_NO && process.env.ZAMANE_CUSTOMER_PASSWORD);
  const anyReachable = primaryResult.status === "reachable" || fallbackResult.status === "reachable";

  return NextResponse.json({
    ok: anyReachable && hasCustomer,
    credentialsConfigured: hasCustomer,
    servers: {
      primary: primaryResult,
      fallback: fallbackResult,
    },
    hint: !anyReachable
      ? "Her iki KamuSM sunucusu da erisilemez durumda. Bakim/guncelleme sebebiyle gecici olarak kapali olabilir."
      : !hasCustomer
        ? ".env.local dosyasinda ZAMANE_CUSTOMER_NO ve ZAMANE_CUSTOMER_PASSWORD tanimlanmamis."
        : undefined,
  });
}
