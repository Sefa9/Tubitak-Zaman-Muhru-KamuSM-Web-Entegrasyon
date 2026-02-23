// Component: Footer - powered by Solvena branding
import Image from "next/image";

export default function Footer() {
  return (
    <footer className="mt-16 pt-8 border-t border-gray-200 dark:border-gray-800">
      <div className="flex flex-col items-center gap-3">
        <a
          href="https://solvena.net"
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-2.5 transition-opacity hover:opacity-80"
        >
          <Image
            src="/solvena-logo.png"
            alt="Solvena Yazilim A.S."
            width={28}
            height={28}
            className="rounded"
          />
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Powered by{" "}
            <span className="font-semibold text-gray-700 dark:text-gray-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              Solvena Yazilim A.S.
            </span>
          </span>
        </a>
        <p className="text-xs text-gray-400 dark:text-gray-500 pb-6">
          solvena.net
        </p>
      </div>
    </footer>
  );
}
