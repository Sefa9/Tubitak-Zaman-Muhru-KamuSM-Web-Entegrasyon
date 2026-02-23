// Component: FileUploader - drag-and-drop file upload area for timestamp requests
"use client";

import { useCallback, useState, useRef } from "react";

interface FileUploaderProps {
  onFileSelected: (file: File) => void;
  isLoading: boolean;
}

export default function FileUploader({
  onFileSelected,
  isLoading,
}: FileUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const validateAndSelect = useCallback(
    (file: File) => {
      setValidationError(null);
      if (file.size === 0) {
        setValidationError("Bos dosya (0 byte) yuklenemez. Lutfen gecerli bir dosya secin.");
        return;
      }
      if (file.size > 100 * 1024 * 1024) {
        setValidationError("Dosya cok buyuk (max 100MB).");
        return;
      }
      onFileSelected(file);
    },
    [onFileSelected],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) validateAndSelect(file);
    },
    [validateAndSelect],
  );

  const handleClick = () => inputRef.current?.click();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) validateAndSelect(file);
  };

  return (
    <div
      onClick={handleClick}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`
        relative cursor-pointer rounded-2xl border-2 border-dashed p-12
        transition-all duration-200 text-center
        ${
          isDragging
            ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
            : "border-gray-300 dark:border-gray-600 hover:border-blue-400 hover:bg-gray-50 dark:hover:bg-gray-800/50"
        }
        ${isLoading ? "pointer-events-none opacity-60" : ""}
      `}
    >
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={handleChange}
        disabled={isLoading}
      />

      <div className="flex flex-col items-center gap-4">
        <div className="rounded-full bg-blue-100 dark:bg-blue-900/40 p-4">
          <svg
            className="h-8 w-8 text-blue-600 dark:text-blue-400"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
            />
          </svg>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-3">
            <svg
              className="h-5 w-5 animate-spin text-blue-600"
              viewBox="0 0 24 24"
              fill="none"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
              Zaman damgasi isteniyor...
            </span>
          </div>
        ) : (
          <>
            <p className="text-base font-medium text-gray-700 dark:text-gray-200">
              Dosyanizi surukleyip birakin veya tiklayarak secin
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Her turlu dosya desteklenir (PDF, Word, resim, vb.)
            </p>
          </>
        )}
      </div>

      {validationError && (
        <div className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-2.5 text-sm text-amber-700 dark:text-amber-300">
          {validationError}
        </div>
      )}
    </div>
  );
}
