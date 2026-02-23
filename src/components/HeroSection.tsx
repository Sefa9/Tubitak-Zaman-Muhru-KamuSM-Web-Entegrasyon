// Component: HeroSection - intro section with TUBiTAK logo, title and description
import Image from "next/image";

export default function HeroSection() {
  return (
    <section className="text-center mb-10">
      <div className="flex justify-center mb-6">
        <Image
          src="/tubitak-logo.png"
          alt="TUBiTAK BiLGEM KamuSM"
          width={180}
          height={60}
          priority
          className="h-auto w-auto max-h-14 dark:brightness-0 dark:invert"
        />
      </div>

      <div className="inline-flex items-center gap-2 rounded-full bg-blue-100 dark:bg-blue-900/40 px-4 py-1.5 text-sm font-medium text-blue-700 dark:text-blue-300 mb-5">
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
            d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        RFC 3161 Uyumlu
      </div>
      <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mb-3">
        Zaman Damgasi Servisi
      </h1>
      <p className="text-base text-gray-600 dark:text-gray-400 max-w-xl mx-auto leading-relaxed">
        KamuSM / TUBiTAK BiLGEM Zaman Damgasi sunucusu ile dosyalarinizi
        damgalayin. Dosyanizin belirli bir tarihte var oldugunu kanitsallastirin.
      </p>
    </section>
  );
}
