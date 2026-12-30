import { Check, Download, Edit3, Loader2, Play, RotateCw, X } from "lucide-react";
import { useState } from "react";
import { CAST_BY_ID } from "../data/cast";
import { estimateLineDurationSec, formatTimecode } from "../lib/audioStitcher";
import type { AudioStatus, DialogueLine, DramaScene, GeneratedAudioEntry } from "../types/drama";

interface ScenesViewProps {
  scenes: DramaScene[];
  activeSceneId: string;
  onSelectScene: (sceneId: string) => void;
  audioMap: Record<string, GeneratedAudioEntry>;
  statusMap: Record<string, AudioStatus>;
  errorMap: Record<string, string>;
  activeLineId: string | null;
  isBatchGenerating: boolean;
  onGenerateScene: (sceneId: string) => void;
  onPlayScene: (sceneId: string) => void;
  onDownloadSceneWav: (sceneId: string) => void;
  onPlayLine: (sceneId: string, line: DialogueLine) => void;
  onRegenerateLine: (sceneId: string, line: DialogueLine) => void;
  onUpdateLine: (sceneId: string, lineId: string, patch: Partial<DialogueLine>) => void;
}

export function ScenesView({
  scenes,
  activeSceneId,
  onSelectScene,
  audioMap,
  statusMap,
  errorMap,
  activeLineId,
  isBatchGenerating,
  onGenerateScene,
  onPlayScene,
  onDownloadSceneWav,
  onPlayLine,
  onRegenerateLine,
  onUpdateLine,
}: ScenesViewProps) {
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [draftEmotion, setDraftEmotion] = useState("");
  const [draftPause, setDraftPause] = useState(450);
  const [imgError, setImgError] = useState<Record<string, boolean>>({});

  const scene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0];
  if (!scene) return null;

  const readyCount = scene.lines.filter((l) => Boolean(audioMap[l.id])).length;
  const totalCount = scene.lines.length;
  const sceneGenerating = scene.lines.some((l) => statusMap[l.id] === "generating");
  const sceneComplete = totalCount > 0 && readyCount === totalCount;
  const sceneEstSec = scene.lines.reduce(
    (sum, l) =>
      sum +
      (audioMap[l.id]
        ? audioMap[l.id].durationSec + l.pauseAfterMs / 1000
        : estimateLineDurationSec(l.text, l.pauseAfterMs)),
    0,
  );

  const startEdit = (line: DialogueLine) => {
    setEditingLineId(line.id);
    setDraftText(line.text);
    setDraftEmotion(line.emotion);
    setDraftPause(line.pauseAfterMs);
  };

  const cancelEdit = () => {
    setEditingLineId(null);
  };

  const saveEdit = (lineId: string) => {
    if (!draftText.trim()) return;
    onUpdateLine(scene.id, lineId, {
      text: draftText.trim(),
      emotion: draftEmotion.trim() || "Natural conversational delivery",
      pauseAfterMs: Math.max(0, Math.min(3000, Number(draftPause) || 450)),
    });
    setEditingLineId(null);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-8 pb-28 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
      {/* Chapter navigation rail */}
      <aside className="lg:col-span-3">
        <div className="lg:sticky lg:top-24 space-y-3">
          <p className="text-xs font-medium tracking-[0.12em] text-[#78716C] uppercase px-2">
            Scenes 01–09
          </p>
          <div className="flex lg:flex-col overflow-x-auto lg:overflow-visible gap-1 pb-2 lg:pb-0 border-b lg:border-b-0 lg:border-r border-[#D9D1C3] lg:pr-4">
            {scenes.map((item) => {
              const isSelected = item.id === scene.id;
              const rCount = item.lines.filter((l) => Boolean(audioMap[l.id])).length;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectScene(item.id);
                    setEditingLineId(null);
                  }}
                  className={`text-left px-2.5 py-2 rounded-md transition-colors duration-150 cursor-pointer shrink-0 lg:w-full ${
                    isSelected
                      ? "bg-[#F2EDE4] text-[#1C1917]"
                      : "text-[#57534E] hover:bg-[#F2EDE4]/50 hover:text-[#1C1917]"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-mono tabular-nums text-[#78716C]">
                      {String(item.sceneNumber).padStart(2, "0")}
                    </span>
                    <span className="hidden lg:inline text-[11px] font-mono tabular-nums text-[#78716C]">
                      {rCount}/{item.lines.length}
                    </span>
                  </div>
                  <p className="text-sm font-medium mt-0.5 whitespace-nowrap lg:whitespace-normal leading-snug">
                    {item.title}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main screenplay directing & reading canvas */}
      <div className="lg:col-span-9 space-y-8 max-w-3xl">
        {/* Scene header artwork */}
        <figure className="space-y-3">
          <div className="relative aspect-[16/9] max-h-[290px] w-full overflow-hidden bg-[#292524] border border-[#D9D1C3]">
            {!imgError[scene.id] ? (
              <img
                src={scene.artworkPath}
                alt={scene.artworkAlt}
                referrerPolicy="no-referrer"
                onError={() => setImgError((prev) => ({ ...prev, [scene.id]: true }))}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#292524] to-[#78350F]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex flex-col justify-end p-5 sm:p-6">
              <p className="text-xs tracking-[0.14em] uppercase text-[#E8E1D5]">
                Scene {String(scene.sceneNumber).padStart(2, "0")} · {scene.setting}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#FBF9F5] mt-1">
                {scene.title}
              </h1>
              <p className="font-telugu text-sm text-[#F2EDE4] mt-0.5">
                {scene.teluguTitle}
              </p>
            </div>
          </div>
          <figcaption className="text-sm leading-relaxed text-[#57534E]">
            {scene.synopsis}
          </figcaption>
        </figure>

        {/* Scene action toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 py-4 border-y border-[#D9D1C3]">
          <div className="text-xs text-[#57534E] font-mono tabular-nums flex items-center gap-3">
            <span>{readyCount}/{totalCount} lines ready</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimecode(sceneEstSec)} duration</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!sceneComplete && (
              <button
                type="button"
                onClick={() => onGenerateScene(scene.id)}
                disabled={sceneGenerating || isBatchGenerating}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FBF9F5] bg-[#9A3412] hover:bg-[#7C2D12] disabled:bg-[#78716C] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                {sceneGenerating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {sceneGenerating ? "Generating Scene..." : "Generate Scene Audio"}
              </button>
            )}

            <button
              type="button"
              onClick={() => onPlayScene(scene.id)}
              disabled={readyCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1C1917] hover:bg-[#292524] disabled:opacity-40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play Scene
            </button>

            <button
              type="button"
              onClick={() => onDownloadSceneWav(scene.id)}
              disabled={readyCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] border border-[#D9D1C3] hover:border-[#1C1917] disabled:opacity-40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Scene WAV
            </button>
          </div>
        </div>

        {/* Spoken dialogue screenplay list */}
        <div className="divide-y divide-[#D9D1C3]">
          {scene.lines.map((line, index) => {
            const actor = CAST_BY_ID[line.characterId];
            const audioEntry = audioMap[line.id];
            const status = statusMap[line.id] ?? (audioEntry ? "ready" : "idle");
            const lineError = errorMap[line.id];
            const isEditing = editingLineId === line.id;
            const isActive = activeLineId === line.id;

            return (
              <div
                key={line.id}
                className={`py-5 transition-colors duration-150 ${
                  isActive ? "bg-[#F2EDE4]/70 -mx-4 px-4" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-baseline flex-wrap gap-x-2.5 gap-y-0.5 min-w-0">
                    <span className="font-mono text-xs text-[#78716C] tabular-nums">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span
                      className="text-sm font-semibold"
                      style={{ color: actor.accentHex }}
                    >
                      {actor.name}
                    </span>
                    <span className="font-telugu text-xs text-[#57534E]">
                      {actor.teluguName}
                    </span>
                    <span aria-hidden="true" className="text-[#A8A29E] text-xs">
                      ·
                    </span>
                    <span className="text-xs italic text-[#78716C]">
                      {line.emotion}
                    </span>
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[11px] text-[#78716C] tabular-nums hidden sm:inline mr-1">
                        {audioEntry
                          ? formatTimecode(audioEntry.durationSec)
                          : `~${Math.round(estimateLineDurationSec(line.text, 0))}s`}
                      </span>

                      <button
                        type="button"
                        onClick={() => onPlayLine(scene.id, line)}
                        disabled={status === "generating"}
                        aria-label={audioEntry ? "Play line" : "Generate and play line"}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#D9D1C3] text-[#1C1917] hover:border-[#9A3412] hover:text-[#9A3412] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {status === "generating" ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3 h-3 fill-current" />
                        )}
                        <span className="hidden sm:inline">
                          {status === "generating"
                            ? "Wait"
                            : audioEntry
                              ? "Play"
                              : "Speak"}
                        </span>
                      </button>

                      {audioEntry && (
                        <button
                          type="button"
                          onClick={() => onRegenerateLine(scene.id, line)}
                          disabled={status === "generating"}
                          title="Regenerate audio for this line"
                          aria-label="Regenerate audio for this line"
                          className="p-1.5 text-[#78716C] hover:text-[#1C1917] disabled:opacity-40 cursor-pointer"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => startEdit(line)}
                        title="Edit dialogue line"
                        aria-label="Edit dialogue line"
                        className="p-1.5 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="mt-3 space-y-3 pl-0 sm:pl-7">
                    <textarea
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      rows={3}
                      className="w-full font-telugu text-[16px] leading-[1.7] p-3 bg-white border border-[#D9D1C3] rounded-md focus:outline-none focus:border-[#9A3412]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="text-xs text-[#57534E] space-y-1">
                        <span>Acting emotion note</span>
                        <input
                          type="text"
                          value={draftEmotion}
                          onChange={(e) => setDraftEmotion(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-[#D9D1C3] rounded-md focus:outline-none focus:border-[#9A3412]"
                        />
                      </label>
                      <label className="text-xs text-[#57534E] space-y-1">
                        <span>Natural pause after line (ms)</span>
                        <input
                          type="number"
                          min={0}
                          max={3000}
                          step={50}
                          value={draftPause}
                          onChange={(e) => setDraftPause(Number(e.target.value))}
                          className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-[#D9D1C3] rounded-md focus:outline-none focus:border-[#9A3412]"
                        />
                      </label>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(line.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#9A3412] hover:bg-[#7C2D12] rounded-md cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Save Line
                      </button>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#57534E] border border-[#D9D1C3] hover:text-[#1C1917] rounded-md cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 pl-0 sm:pl-7 space-y-1.5">
                    <p className="font-telugu text-[17px] leading-[1.85] text-[#1C1917]">
                      {line.text}
                    </p>
                    {lineError && (
                      <p className="text-xs text-[#9A3412]">
                        Audio error: {lineError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
