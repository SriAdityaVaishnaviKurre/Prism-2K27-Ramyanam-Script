import { Download, Loader2, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { CAST_BY_ID } from "../data/cast";
import { formatTimecode } from "../lib/audioStitcher";
import type { DialogueLine, DramaScene } from "../types/drama";

interface AudioTransportBarProps {
  currentScene: DramaScene | null;
  currentLine: DialogueLine | null;
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  playbackRate: number;
  readyLinesCount: number;
  totalLinesCount: number;
  isExportingMaster: boolean;
  onTogglePlayPause: () => void;
  onPrevLine: () => void;
  onNextLine: () => void;
  onSeek: (timeSec: number) => void;
  onCyclePlaybackRate: () => void;
  onDownloadMasterWav: () => void;
}

export function AudioTransportBar({
  currentScene,
  currentLine,
  isPlaying,
  currentTimeSec,
  durationSec,
  playbackRate,
  readyLinesCount,
  totalLinesCount,
  isExportingMaster,
  onTogglePlayPause,
  onPrevLine,
  onNextLine,
  onSeek,
  onCyclePlaybackRate,
  onDownloadMasterWav,
}: AudioTransportBarProps) {
  const actor = currentLine ? CAST_BY_ID[currentLine.characterId] : null;
  const safeDuration = Math.max(0.01, durationSec || 0.01);

  return (
    <div
      role="region"
      aria-label="Audio drama playback controls"
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#FBF9F5]/95 backdrop-blur-sm border-t border-[#D9D1C3]"
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-16 flex items-center gap-3 sm:gap-6">
        {/* Transport buttons */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onPrevLine}
            disabled={readyLinesCount === 0}
            aria-label="Previous dialogue line"
            className="p-2 text-[#57534E] hover:text-[#1C1917] disabled:opacity-35 cursor-pointer transition-colors"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlayPause}
            disabled={readyLinesCount === 0}
            aria-label={isPlaying ? "Pause audio" : "Play audio"}
            className="w-10 h-10 rounded-full bg-[#9A3412] hover:bg-[#7C2D12] disabled:bg-[#A8A29E] text-[#FBF9F5] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNextLine}
            disabled={readyLinesCount === 0}
            aria-label="Next dialogue line"
            className="p-2 text-[#57534E] hover:text-[#1C1917] disabled:opacity-35 cursor-pointer transition-colors"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Active line info + scrubber */}
        <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <p className="truncate text-[#1C1917] font-medium">
              {currentScene && actor ? (
                <>
                  <span>Scene {currentScene.sceneNumber}: {actor.name}</span>
                  <span className="hidden sm:inline text-[#78716C] font-normal font-telugu ml-2">
                    {currentLine?.text}
                  </span>
                </>
              ) : (
                <span className="text-[#57534E]">
                  {readyLinesCount > 0
                    ? `Ready (${readyLinesCount}/${totalLinesCount} lines synthesized)`
                    : "Press Generate Full Drama to begin synthesis"}
                </span>
              )}
            </p>
            <span className="font-mono text-[11px] text-[#57534E] tabular-nums shrink-0">
              {formatTimecode(currentTimeSec)} / {formatTimecode(durationSec)}
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={safeDuration}
            step={0.1}
            value={Math.min(currentTimeSec, safeDuration)}
            onChange={(e) => onSeek(Number(e.target.value))}
            disabled={durationSec <= 0}
            aria-label="Playback position"
            className="drama-scrubber w-full"
          />
        </div>

        {/* Secondary speed & export controls */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCyclePlaybackRate}
            title="Change playback speed"
            className="px-2.5 py-1.5 font-mono text-xs text-[#57534E] border border-[#D9D1C3] hover:text-[#1C1917] hover:border-[#1C1917] rounded-md transition-colors cursor-pointer tabular-nums"
          >
            {playbackRate.toFixed(2).replace(/\.00$/, "")}x
          </button>

          <button
            type="button"
            onClick={onDownloadMasterWav}
            disabled={readyLinesCount === 0 || isExportingMaster}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] border border-[#D9D1C3] hover:border-[#9A3412] hover:text-[#9A3412] disabled:opacity-40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            {isExportingMaster ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Master WAV
          </button>
        </div>
      </div>
    </div>
  );
}
