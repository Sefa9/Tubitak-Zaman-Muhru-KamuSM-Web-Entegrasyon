"use client";

import { useState, useCallback } from "react";
import HeroSection from "@/components/HeroSection";
import TabSwitcher from "@/components/TabSwitcher";
import FileUploader from "@/components/FileUploader";
import TimestampResult from "@/components/TimestampResult";
import ValidationPanel from "@/components/ValidationPanel";
import InfoCard from "@/components/InfoCard";
import Footer from "@/components/Footer";
import {
  requestTimestampForFile,
  type TimestampResponse,
} from "@/lib/api-client";

export default function Home() {
  const [activeTab, setActiveTab] = useState<"stamp" | "validate">("stamp");
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<TimestampResponse | null>(null);

  const handleFileSelected = useCallback(async (file: File) => {
    setIsLoading(true);
    setResult(null);

    try {
      const response = await requestTimestampForFile(file);
      setResult(response);
    } catch (err) {
      const details = (err as Error & { details?: string })?.details;
      setResult({
        success: false,
        hashHex: "",
        algorithm: "SHA-256",
        createdAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : "Bilinmeyen hata",
        details,
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleDownload = useCallback(() => {
    if (!result?.timestamp) return;

    const bytes = atob(result.timestamp);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) {
      arr[i] = bytes.charCodeAt(i);
    }

    const blob = new Blob([arr], { type: "application/timestamp-reply" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.fileName || "document"}.zd`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [result]);

  const handleSwitchToValidate = useCallback(() => {
    setActiveTab("validate");
  }, []);

  return (
    <main className="min-h-screen bg-white dark:bg-gray-950">
      <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <HeroSection />

        <TabSwitcher activeTab={activeTab} onTabChange={setActiveTab} />

        {activeTab === "stamp" ? (
          <div className="space-y-6">
            <FileUploader
              onFileSelected={handleFileSelected}
              isLoading={isLoading}
            />

            {result && (
              <TimestampResult
                result={result}
                onDownload={handleDownload}
                onValidate={handleSwitchToValidate}
              />
            )}
          </div>
        ) : (
          <ValidationPanel
            initialTimestamp={result?.timestamp}
            initialHash={result?.hashHex}
          />
        )}

        <InfoCard />

        <Footer />
      </div>
    </main>
  );
}
