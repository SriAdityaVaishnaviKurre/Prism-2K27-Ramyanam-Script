import { AudioLines, Download, Loader2, Play, Volume2 } from "lucide-react";
import { useState } from "react";
import { formatTimecode, estimateLineDurationSec } from "../lib/audioStitcher";
import type { DramaScene, GeneratedAudioEntry, AudioStatus } from "../types/drama";

interface StageViewProps {
  scenes: DramaScene[];
  audioMap: Record<string, GeneratedAudioEntry>;
  statusMap: Record<string, AudioStatus>;
  isBatchGenerating: boolean;
  batchProgressText: string;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  onGenerateFullDrama: () => void;
  onPlayFullDrama: () => void;
  onOpenScene: (sceneId: string) => void;
  onGenerateScene: (sceneId: string) => void;
  onPlayScene: (sceneId: string) => void;
  onDownloadMasterWav: () => void;
  onOpenScriptImport: () => void;
  activeSceneId: string;
  isExportingMaster: boolean;
}

export function StageView({
  scenes,
  audioMap,
  statusMap,
  isBatchGenerating,
  batchProgressText,
  sfxEnabled,
  onToggleSfx,
  onGenerateFullDrama,
  onPlayFullDrama,
  onOpenScene,
  onGenerateScene,
  onPlayScene,
  onDownloadMasterWav,
  onOpenScriptImport,
  activeSceneId,
  isExportingMaster,
}: StageViewProps) {
  const [heroImgError, setHeroImgError] = useState(false);

  const totalLines = scenes.reduce((sum, s) => sum + s.lines.length, 0);
  const readyLines = scenes.reduce(
    (sum, s) => sum + s.lines.filter((l) => Boolean(audioMap[l.id])).length,
    0,
  );
  const totalEstimatedSec = scenes.reduce(
    (sum, s) =>
      sum +
      s.lines.reduce(
        (lineSum, l) =>
          lineSum +
          (audioMap[l.id]
            ? audioMap[l.id].durationSec + l.pauseAfterMs / 1000
            : estimateLineDurationSec(l.text, l.pauseAfterMs)),
        0,
      ),
    0,
  );
  const allReady = totalLines > 0 && readyLines === totalLines;
  const pctReady = totalLines > 0 ? Math.round((readyLines / totalLines) * 100) : 0;

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-10 pb-28 space-y-12">
      {/* Exhibition Marquee Hero — 2-column stretch */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-[0.14em] text-[#78350F] uppercase">
              Cultural Stage Audio Production · Andhra Telugu
            </p>
            <h1 className="font-display text-[clamp(2.5rem,4.5vw,4.15rem)] font-semibold leading-[1.06] text-[#1C1917] [text-wrap:balance]">
              Telugu Ramayanam
            </h1>
            <p className="font-telugu text-lg text-[#57534E]">
              సంపూర్ణ తెలుగు రామాయణం · పన్నెండు పాత్రల నాటక ప్రదర్శన
            </p>
          </div>

          <p className="text-[15px] leading-[1.7] text-[#44403C] max-w-[60ch]">
            A complete nine-scene cinematic stage play spoken in clear, natural
            Andhra Telugu by twelve locked character voices. Pure conversational
            acting with natural pauses and emotional expression—no singing, no
            chanting, and no background music under dialogue.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={allReady ? onPlayFullDrama : onGenerateFullDrama}
              disabled={isBatchGenerating}
              className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-[#FBF9F5] bg-[#9A3412] hover:bg-[#7C2D12] disabled:bg-[#78716C] rounded-md transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412]"
            >
              {isBatchGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating Audio...
                </>
              ) : allReady ? (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Play Complete Drama
                </>
              ) : (
                <>
                  <AudioLines className="w-4 h-4" />
                  {readyLines > 0 ? "Continue Generating Drama" : "Generate Full Drama"}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenScriptImport}
              className="px-2 py-2 text-sm font-medium text-[#1C1917] border-b border-[#D9D1C3] hover:border-[#9A3412] transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
            >
              Paste Your Supplied Script
            </button>
          </div>

          {isBatchGenerating && (
            <div className="space-y-2 pt-1 max-w-md">
              <div className="flex items-center justify-between text-xs text-[#57534E]">
                <span>{batchProgressText}</span>
                <span className="font-mono tabular-nums">{pctReady}%</span>
              </div>
              <div className="h-1.5 w-full bg-[#E8E1D5] overflow-hidden rounded-full">
                <div
                  className="h-full bg-[#9A3412] transition-transform duration-300 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.03, pctReady / 100)})` }}
                />
              </div>
            </div>
          )}
        </div>

        <figure className="lg:col-span-6 flex flex-col justify-between">
          <div className="relative w-full aspect-[16/9] lg:aspect-auto lg:h-full min-h-[280px] overflow-hidden bg-[#E8E1D5] border border-[#D9D1C3]">
            {!heroImgError ? (
              <img
                src="/src/assets/images/stage_hero_banner_1798655112412.jpg"
                alt="Classical sandstone assembly hall lit by oil lamps with the sacred bow of Shiva at center"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#292524] to-[#78350F] text-[#FBF9F5] p-6 text-center">
                <p className="font-display text-3xl">Telugu Ramayanam</p>
                <p className="text-xs mt-2 text-[#E8E1D5]">PRISM 2K27 Stage Drama</p>
              </div>
            )}
          </div>
          <figcaption className="mt-2.5 flex items-center justify-between text-xs text-[#78716C] italic font-display">
            <span>Fig. 1 — Act I setting: Royal Assembly Hall of Mithila</span>
            <span className="not-italic font-sans">9 scenes in original order</span>
          </figcaption>
        </figure>
      </section>

      {/* Full-width 4-column production summary strip */}
      <section className="border-y border-[#D9D1C3] py-6 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
        <div>
          <p className="text-xs text-[#78716C]">Original Scenes</p>
          <p className="font-display text-3xl font-semibold text-[#1C1917] tabular-nums mt-1">
            {scenes.length}
          </p>
          <p className="text-xs text-[#57534E] mt-0.5 tabular-nums">
            {totalLines} dialogue lines total
          </p>
        </div>

        <div>
          <p className="text-xs text-[#78716C]">Locked Cast Voices</p>
          <p className="font-display text-3xl font-semibold text-[#1C1917] tabular-nums mt-1">
            12
          </p>
          <p className="text-xs text-[#57534E] mt-0.5">
            Consistent identity per scene
          </p>
        </div>

        <div>
          <p className="text-xs text-[#78716C]">Estimated Duration</p>
          <p className="font-mono text-2xl font-medium text-[#1C1917] tabular-nums mt-1.5">
            {formatTimecode(totalEstimatedSec)}
          </p>
          <p className="text-xs text-[#57534E] mt-1">
            Natural spoken pace with pauses
          </p>
        </div>

        <div>
          <p className="text-xs text-[#78716C]">Audio Generated</p>
          <p className="font-mono text-2xl font-medium text-[#1C1917] tabular-nums mt-1.5">
            {readyLines} / {totalLines}
          </p>
          <p className="text-xs text-[#57534E] mt-1 tabular-nums">
            {readyLines === 0
              ? "Click Generate to render WAVs"
              : `${pctReady}% ready for playback`}
          </p>
        </div>
      </section>

      {/* Sound Design Directives Bar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#D9D1C3] pb-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#57534E]">
          <span className="font-medium text-[#1C1917]">Audio Policy</span>
          <span aria-hidden="true">·</span>
          <span>Background music: Off</span>
          <span aria-hidden="true">·</span>
          <span>Singing: Off</span>
          <span aria-hidden="true">·</span>
          <span>Musical instruments: Off</span>
          <span aria-hidden="true">·</span>
          <span>Spoken dialogue: On</span>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={onToggleSfx}
            aria-pressed={sfxEnabled}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
              sfxEnabled
                ? "bg-[#F2EDE4] border-[#9A3412] text-[#9A3412]"
                : "bg-transparent border-[#D9D1C3] text-[#57534E] hover:text-[#1C1917]"
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            Scene Transition SFX: {sfxEnabled ? "Subtle" : "Off"}
          </button>

          <button
            type="button"
            onClick={onDownloadMasterWav}
            disabled={readyLines === 0 || isExportingMaster}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[#1C1917] text-[#1C1917] hover:bg-[#1C1917] hover:text-[#FBF9F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            {isExportingMaster ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Download Master WAV
          </button>
        </div>
      </section>

      {/* Nine-Scene Programme Index */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-3xl font-semibold text-[#1C1917]">
            Nine-Scene Programme
          </h2>
          <p className="text-xs text-[#78716C]">
            Select any scene to direct, audition, or export individually
          </p>
        </div>

        <div className="divide-y divide-[#D9D1C3] border-y border-[#D9D1C3]">
          {scenes.map((scene) => {
            const lineCount = scene.lines.length;
            const readyCount = scene.lines.filter((l) => Boolean(audioMap[l.id])).length;
            const isGeneratingScene = scene.lines.some((l) => statusMap[l.id] === "generating");
            const sceneEstSec = scene.lines.reduce(
              (sum, l) =>
                sum +
                (audioMap[l.id]
                  ? audioMap[l.id].durationSec + l.pauseAfterMs / 1000
                  : estimateLineDurationSec(l.text, l.pauseAfterMs)),
              0,
            );
            const sceneComplete = lineCount > 0 && readyCount === lineCount;
            const isCurrent = scene.id === activeSceneId;

            return (
              <div
                key={scene.id}
                className={`py-4 px-3 -mx-3 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-center transition-colors duration-150 ${
                  isCurrent ? "bg-[#F2EDE4]/70" : "hover:bg-[#F2EDE4]/45"
                }`}
              >
                <div className="md:col-span-6 flex items-baseline gap-4 min-w-0">
                  <span className="font-mono text-xs text-[#78716C] tabular-nums shrink-0">
                    {String(scene.sceneNumber).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenScene(scene.id)}
                      className="text-left font-display text-xl font-semibold text-[#1C1917] hover:text-[#9A3412] transition-colors cursor-pointer block truncate"
                    >
                      {scene.title}
                    </button>
                    <p className="text-xs text-[#57534E] font-telugu mt-0.5 truncate">
                      {scene.teluguTitle} · {scene.setting}
                    </p>
                  </div>
                </div>

                <div className="md:col-span-3 flex items-center gap-3 text-xs text-[#57534E] font-mono tabular-nums">
                  <span>{formatTimecode(sceneEstSec)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {readyCount}/{lineCount} audio
                  </span>
                </div>

                <div className="md:col-span-3 flex items-center md:justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenScene(scene.id)}
                    className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Open Script
                  </button>

                  {sceneComplete ? (
                    <button
                      type="button"
                      onClick={() => onPlayScene(scene.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1C1917] hover:bg-[#9A3412] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      Play
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onGenerateScene(scene.id)}
                      disabled={isGeneratingScene || isBatchGenerating}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#9A3412] border border-[#9A3412] hover:bg-[#9A3412] hover:text-[#FBF9F5] disabled:opacity-45 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isGeneratingScene && <Loader2 className="w-3 h-3 animate-spin" />}
                      {isGeneratingScene ? "Generating" : "Generate"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
