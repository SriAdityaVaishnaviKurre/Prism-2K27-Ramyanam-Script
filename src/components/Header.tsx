import { Square } from "lucide-react";
import type { WorkspaceTab } from "../types/drama";

interface HeaderProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  isBatchGenerating: boolean;
  onGenerateFullDrama: () => void;
  onStopBatch: () => void;
  allReady: boolean;
  onPlayFullDrama: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "stage", label: "Stage" },
  { id: "scenes", label: "Scenes" },
  { id: "cast", label: "Cast" },
  { id: "script", label: "Script" },
];

export function Header({
  activeTab,
  onSelectTab,
  isBatchGenerating,
  onGenerateFullDrama,
  onStopBatch,
  allReady,
  onPlayFullDrama,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-[#D9D1C3]">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab("stage")}
          className="font-display text-2xl font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A3412]"
        >
          PRISM 2K27
        </button>

        {/* Zone 2: 4 single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A3412] ${
                  isActive
                    ? "text-[#1C1917]"
                    : "text-[#57534E] hover:text-[#1C1917]"
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 bottom-0 h-[2px] bg-[#9A3412] transition-opacity duration-150 ${
                    isActive ? "opacity-100" : "opacity-0"
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="hidden sm:flex items-center shrink-0">
          {isBatchGenerating ? (
            <button
              type="button"
              onClick={onStopBatch}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#FBF9F5] bg-[#1C1917] hover:bg-[#292524] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412]"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop Generation
            </button>
          ) : (
            <button
              type="button"
              onClick={allReady ? onPlayFullDrama : onGenerateFullDrama}
              className="px-4 py-2 text-xs font-semibold text-[#FBF9F5] bg-[#9A3412] hover:bg-[#7C2D12] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412]"
            >
              {allReady ? "Play Full Drama" : "Generate Full Drama"}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
