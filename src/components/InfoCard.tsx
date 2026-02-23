// Component: InfoCard - informational section about the timestamp service
"use client";

import { useEffect, useState } from "react";

interface ServerCheck {
  url: string;
  status: "reachable" | "unreachable" | "error";
  responseTimeMs: number;
  error?: string;
}

interface HealthResult {
  ok: boolean;
  credentialsConfigured: boolean;
  servers: {
    primary: ServerCheck;
    fallback: ServerCheck;
  };
  hint?: string;
}

export default function InfoCard() {
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [checking, setChecking] = useState(false);

  const checkHealth = async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/health");
      if (res.ok) setHealth(await res.json());
    } catch { /* silently fail */ }
    setChecking(false);
  };

  useEffect(() => { checkHealth(); }, []);

  return (
    <section className="mt-12 space-y-6">
      {/* Connection Status */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
            Sunucu Durumu
          </h2>
          <button
            onClick={checkHealth}
            disabled={checking}
            className="text-xs text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
          >
            {checking ? "Kontrol ediliyor..." : "Yenile"}
          </button>
        </div>

        {health ? (
          <div className="space-y-2">
            <ServerRow label="Ana Sunucu" check={health.servers.primary} />
            <ServerRow label="Yedek Sunucu" check={health.servers.fallback} />
            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-200 dark:border-gray-700">
              <StatusDot ok={health.credentialsConfigured} />
              <span className="text-xs text-gray-600 dark:text-gray-400">
                Kimlik bilgileri {health.credentialsConfigured ? "tanimli" : "tanimli degil"}
              </span>
            </div>
            {health.hint && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-2">
                {health.hint}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-gray-500">Kontrol ediliyor...</p>
        )}
      </div>

      {/* How it works */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Nasil Calisir?
        </h2>
        <div className="grid sm:grid-cols-3 gap-6">
          <Step
            number="1"
            title="Dosya Yukle"
            description="Damgalamak istediginiz dosyayi surukleyip birakin veya secin."
          />
          <Step
            number="2"
            title="Hash & Damgala"
            description="SHA-256 hash hesaplanir ve KamuSM TSA sunucusuna RFC 3161 istegi gonderilir."
          />
          <Step
            number="3"
            title="Sakla & Dogrula"
            description=".zd dosyasini indirip orijinal dosya ile birlikte arsivleyin."
          />
        </div>

        <div className="mt-6 pt-5 border-t border-gray-200 dark:border-gray-700">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
            Java &rarr; Web Donusumu
          </h3>
          <div className="grid sm:grid-cols-2 gap-3 text-xs text-gray-600 dark:text-gray-400 font-mono">
            <div className="rounded-lg bg-white dark:bg-gray-800 p-3 border border-gray-200 dark:border-gray-700">
              <span className="text-red-500 dark:text-red-400">Java:</span>{" "}
              TSSettings(&quot;http://tzd.kamusm.gov.tr&quot;, 2, &quot;PASS&quot;, SHA256)
            </div>
            <div className="rounded-lg bg-white dark:bg-gray-800 p-3 border border-gray-200 dark:border-gray-700">
              <span className="text-green-500 dark:text-green-400">Web:</span>{" "}
              HTTP POST + Basic Auth + RFC 3161 ASN.1
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ServerRow({ label, check }: { label: string; check: ServerCheck }) {
  const ok = check.status === "reachable";
  return (
    <div className="flex items-center justify-between text-xs">
      <div className="flex items-center gap-2">
        <StatusDot ok={ok} />
        <span className="text-gray-700 dark:text-gray-300 font-medium">{label}</span>
        <span className="text-gray-400 dark:text-gray-500 font-mono">{check.url}</span>
      </div>
      <span className={ok ? "text-green-600 dark:text-green-400" : "text-red-500 dark:text-red-400"}>
        {ok ? `${check.responseTimeMs}ms` : check.error || "Erisilemez"}
      </span>
    </div>
  );
}

function StatusDot({ ok }: { ok: boolean }) {
  return (
    <span className={`inline-block h-2 w-2 rounded-full ${ok ? "bg-green-500" : "bg-red-500"}`} />
  );
}

function Step({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
        {number}
      </div>
      <div>
        <h3 className="font-semibold text-gray-800 dark:text-gray-200">
          {title}
        </h3>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {description}
        </p>
      </div>
    </div>
  );
}
