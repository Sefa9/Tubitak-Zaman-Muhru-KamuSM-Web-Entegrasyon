// Component: TimestampResult - displays timestamp response details and download button
"use client";

import { useState } from "react";
import type { TimestampResponse } from "@/lib/api-client";

interface TimestampResultProps {
  result: TimestampResponse;
  onDownload: () => void;
  onValidate: () => void;
}

export default function TimestampResult({
  result,
  onDownload,
  onValidate,
}: TimestampResultProps) {
  const [showDebug, setShowDebug] = useState(false);

  if (!result.success) {
    const isServerDown =
      result.error?.includes("baglanilamiyor") ||
      result.details?.includes("ECONNRESET") ||
      result.details?.includes("ECONNREFUSED");

    const isAuthFailure =
      result.error?.includes("Kimlik dogrulamasi") ||
      result.details?.includes("dogrulama basarisiz");

    return (
      <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/30 p-6">
        <div className="flex items-start gap-3">
          <svg
            className="h-6 w-6 text-red-500 mt-0.5 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
            />
          </svg>
          <div className="flex-1">
            <h3 className="font-semibold text-red-800 dark:text-red-300">
              Zaman Damgasi Alinamadi
            </h3>
            <p className="mt-1 text-sm text-red-700 dark:text-red-400">
              {result.error}
            </p>

            {isAuthFailure && (
              <div className="mt-3 rounded-lg bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 p-3">
                <p className="text-xs font-medium text-orange-800 dark:text-orange-300 mb-1">
                  Kimlik Dogrulama Hatasi
                </p>
                <ul className="text-xs text-orange-700 dark:text-orange-400 space-y-1 list-disc list-inside">
                  <li><code className="bg-orange-100 dark:bg-orange-900/50 px-1 rounded">.env.local</code> dosyasindaki <code className="bg-orange-100 dark:bg-orange-900/50 px-1 rounded">ZAMANE_CUSTOMER_NO</code> ve <code className="bg-orange-100 dark:bg-orange-900/50 px-1 rounded">ZAMANE_CUSTOMER_PASSWORD</code> degerlerini kontrol edin</li>
                  <li>Hesabinizin aktif ve kredi bakiyenizin yeterli oldugundan emin olun</li>
                  <li>Test hesabi (tzd) ve uretim hesabi (zd) farkli olabilir</li>
                </ul>
                <p className="mt-2 text-xs text-orange-600 dark:text-orange-400">
                  Destek: <a href="mailto:bilgi@kamusm.gov.tr" className="underline">bilgi@kamusm.gov.tr</a> / 444 5 576
                </p>
              </div>
            )}

            {isServerDown && !isAuthFailure && (
              <div className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300 mb-1">
                  Sunucu Erisim Hatasi
                </p>
                <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-1 list-disc list-inside">
                  <li>KamuSM sunuculari bakim/guncelleme nedeniyle kapali olabilir</li>
                  <li>IP adresi erisim kisitlamasi olabilir</li>
                </ul>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a
                    href="http://errors.kamusm.gov.tr/zd_portal.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-amber-600 dark:text-amber-400 underline hover:no-underline"
                  >
                    KamuSM Durum Sayfasi
                  </a>
                  <span className="text-xs text-amber-500">|</span>
                  <span className="text-xs text-amber-600 dark:text-amber-400">
                    Destek: 444 5 576
                  </span>
                </div>
              </div>
            )}

            {result.details && (
              <div className="mt-3">
                <button
                  onClick={() => setShowDebug(!showDebug)}
                  className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                >
                  {showDebug ? "Teknik Detaylari Gizle" : "Teknik Detaylar"}
                </button>
                {showDebug && (
                  <pre className="mt-2 rounded-lg bg-gray-900 text-amber-400 p-3 text-xs overflow-x-auto max-h-48 overflow-y-auto whitespace-pre-wrap break-all">
                    {result.details}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950/30 p-6">
      <div className="flex items-start gap-3 mb-4">
        <svg
          className="h-6 w-6 text-green-500 mt-0.5 shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        <div>
          <h3 className="font-semibold text-green-800 dark:text-green-300">
            Zaman Damgasi Basariyla Alindi
          </h3>
          <p className="mt-1 text-sm text-green-700 dark:text-green-400">
            Dosyaniz KamuSM TSA tarafindan damgalandi.
          </p>
        </div>
      </div>

      <div className="space-y-3 text-sm">
        {result.fileName && (
          <DetailRow label="Dosya" value={result.fileName} />
        )}
        <DetailRow label="Algoritma" value={result.algorithm} />
        <DetailRow label="Hash" value={result.hashHex} mono truncate />
        <DetailRow
          label="Tarih"
          value={new Date(result.createdAt).toLocaleString("tr-TR")}
        />
        {result.serverUsed && (
          <DetailRow label="Sunucu" value={result.serverUsed} />
        )}
        {result.timestamp && (
          <DetailRow
            label="Token Boyutu"
            value={`${Math.round((result.timestamp.length * 3) / 4)} bytes`}
          />
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          onClick={onDownload}
          className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 active:scale-[0.98]"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
            />
          </svg>
          .zd Dosyasini Indir
        </button>
        <button
          onClick={onValidate}
          className="flex items-center gap-2 rounded-lg border border-green-300 dark:border-green-700 bg-white dark:bg-transparent px-4 py-2.5 text-sm font-medium text-green-700 dark:text-green-300 transition hover:bg-green-50 dark:hover:bg-green-900/20 active:scale-[0.98]"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
            />
          </svg>
          Dogrula
        </button>
      </div>

      {result.rawResponseHex && (
        <div className="mt-4 pt-4 border-t border-green-200 dark:border-green-800">
          <button
            onClick={() => setShowDebug(!showDebug)}
            className="text-xs font-medium text-green-600 dark:text-green-400 hover:underline"
          >
            {showDebug ? "Debug Bilgisini Gizle" : "Debug: Ham TSA Yaniti"}
          </button>
          {showDebug && (
            <pre className="mt-2 rounded-lg bg-gray-900 text-amber-400 p-3 text-xs overflow-x-auto max-h-40 overflow-y-auto break-all">
              {result.rawResponseHex}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
  truncate = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  truncate?: boolean;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
      <span className="text-gray-500 dark:text-gray-400 min-w-[110px] font-medium">
        {label}:
      </span>
      <span
        className={`text-gray-800 dark:text-gray-200 ${
          mono ? "font-mono text-xs" : ""
        } ${truncate ? "truncate max-w-[400px]" : ""}`}
        title={truncate ? value : undefined}
      >
        {value}
      </span>
    </div>
  );
}
