// Component: ValidationPanel - validate an existing timestamp token against a file
"use client";

import { useState, useRef } from "react";
import { validateTimestamp, type ValidationResponse } from "@/lib/api-client";

interface ValidationPanelProps {
  initialTimestamp?: string;
  initialHash?: string;
}

export default function ValidationPanel({
  initialTimestamp,
  initialHash,
}: ValidationPanelProps) {
  const [tsBase64, setTsBase64] = useState(initialTimestamp || "");
  const [validationResult, setValidationResult] =
    useState<ValidationResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showLogs, setShowLogs] = useState(false);
  const [showStructure, setShowStructure] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const zdInputRef = useRef<HTMLInputElement>(null);

  const handleZdFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const buffer = await file.arrayBuffer();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));
    setTsBase64(base64);
  };

  const handleValidate = async () => {
    if (!tsBase64) {
      setError("Lutfen bir zaman damgasi token yukleyin veya yapistirin.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setValidationResult(null);

    try {
      let fileBase64: string | undefined;

      if (fileInputRef.current?.files?.[0]) {
        const file = fileInputRef.current.files[0];
        const buffer = await file.arrayBuffer();
        fileBase64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));
      }

      const result = await validateTimestamp(tsBase64, initialHash, fileBase64);
      setValidationResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dogrulama hatasi");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Zaman Damgasi Tokeni (.zd dosyasi veya base64)
        </label>
        <div className="flex gap-3">
          <button
            onClick={() => zdInputRef.current?.click()}
            className="shrink-0 rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition"
          >
            .zd Dosyasi Yukle
          </button>
          <input
            ref={zdInputRef}
            type="file"
            className="hidden"
            accept=".zd,.tsr,.tst"
            onChange={handleZdFileUpload}
          />
          <input
            type="text"
            placeholder="veya base64 yapistirin..."
            value={tsBase64 ? `${tsBase64.slice(0, 60)}...` : ""}
            readOnly
            className="flex-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 px-3 py-2.5 text-sm text-gray-600 dark:text-gray-400 font-mono"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Orijinal Dosya (opsiyonel - hash karsilastirmasi icin)
        </label>
        <input
          ref={fileInputRef}
          type="file"
          className="block w-full text-sm text-gray-500 dark:text-gray-400
            file:mr-4 file:py-2.5 file:px-4
            file:rounded-lg file:border file:border-gray-300 dark:file:border-gray-600
            file:text-sm file:font-medium
            file:bg-white dark:file:bg-gray-800 file:text-gray-700 dark:file:text-gray-300
            hover:file:bg-gray-50 dark:hover:file:bg-gray-700
            file:transition file:cursor-pointer"
        />
      </div>

      <button
        onClick={handleValidate}
        disabled={isLoading || !tsBase64}
        className="w-full rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]"
      >
        {isLoading ? "Dogrulaniyor..." : "Zaman Damgasini Dogrula"}
      </button>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-400">
          {error}
        </div>
      )}

      {validationResult && (
        <div
          className={`rounded-xl border p-5 ${
            validationResult.valid
              ? "border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950/30"
              : "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/30"
          }`}
        >
          <div className="flex items-center gap-2 mb-4">
            {validationResult.valid ? (
              <>
                <svg
                  className="h-5 w-5 text-green-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <span className="font-semibold text-green-800 dark:text-green-300">
                  Gecerli Zaman Damgasi
                </span>
              </>
            ) : (
              <>
                <svg
                  className="h-5 w-5 text-red-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                  />
                </svg>
                <span className="font-semibold text-red-800 dark:text-red-300">
                  Gecersiz Zaman Damgasi
                </span>
              </>
            )}
          </div>

          <div className="space-y-2 text-sm">
            {validationResult.status && (
              <Row label="Durum" value={validationResult.statusText || validationResult.status} />
            )}
            {validationResult.serialNumber && (
              <Row label="Seri No" value={validationResult.serialNumber} />
            )}
            {validationResult.generationTime && (
              <Row
                label="Uretim Zamani"
                value={new Date(validationResult.generationTime).toLocaleString("tr-TR")}
              />
            )}
            {validationResult.hashAlgorithmName && (
              <Row label="Hash Algoritma" value={validationResult.hashAlgorithmName} />
            )}
            {validationResult.messageImprintHex && (
              <Row label="Hash" value={validationResult.messageImprintHex} mono />
            )}
            {validationResult.policyOid && (
              <Row label="Policy OID" value={validationResult.policyOid} mono />
            )}
            {validationResult.error && (
              <Row label="Hata" value={validationResult.error} error />
            )}
          </div>

          {/* Debug section: logs and ASN.1 structure */}
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700 space-y-2">
            {validationResult.logs && validationResult.logs.length > 0 && (
              <div>
                <button
                  onClick={() => setShowLogs(!showLogs)}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {showLogs ? "Loglari Gizle" : `Detayli Loglar (${validationResult.logs.length} satir)`}
                </button>
                {showLogs && (
                  <pre className="mt-2 rounded-lg bg-gray-900 text-green-400 p-3 text-xs overflow-x-auto max-h-80 overflow-y-auto leading-relaxed">
                    {validationResult.logs.join("\n")}
                  </pre>
                )}
              </div>
            )}

            {validationResult.rawStructure && (
              <div>
                <button
                  onClick={() => setShowStructure(!showStructure)}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {showStructure ? "ASN.1 Yapisini Gizle" : "ASN.1 Yapisi"}
                </button>
                {showStructure && (
                  <pre className="mt-2 rounded-lg bg-gray-900 text-amber-400 p-3 text-xs overflow-x-auto max-h-80 overflow-y-auto leading-relaxed">
                    {validationResult.rawStructure}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  mono = false,
  error = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  error?: boolean;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
      <span className="text-gray-500 dark:text-gray-400 min-w-[120px] font-medium">
        {label}:
      </span>
      <span
        className={`${
          error
            ? "text-red-600 dark:text-red-400"
            : "text-gray-800 dark:text-gray-200"
        } ${mono ? "font-mono text-xs break-all" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}
