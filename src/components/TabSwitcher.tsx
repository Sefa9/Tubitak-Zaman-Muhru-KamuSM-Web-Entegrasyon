// Component: TabSwitcher - toggle between Stamp and Validate tabs
"use client";

interface TabSwitcherProps {
  activeTab: "stamp" | "validate";
  onTabChange: (tab: "stamp" | "validate") => void;
}

export default function TabSwitcher({
  activeTab,
  onTabChange,
}: TabSwitcherProps) {
  return (
    <div className="flex rounded-xl bg-gray-100 dark:bg-gray-800 p-1 mb-8">
      <button
        onClick={() => onTabChange("stamp")}
        className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition-all ${
          activeTab === "stamp"
            ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm"
            : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
        }`}
      >
        Damgala
      </button>
      <button
        onClick={() => onTabChange("validate")}
        className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition-all ${
          activeTab === "validate"
            ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm"
            : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
        }`}
      >
        Dogrula
      </button>
    </div>
  );
}
