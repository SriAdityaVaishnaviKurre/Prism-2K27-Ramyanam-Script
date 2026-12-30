import { Loader2, Play, Square } from "lucide-react";
import { CAST_PROFILES } from "../data/cast";
import type { CharacterId, DramaScene } from "../types/drama";

interface CastViewProps {
  scenes: DramaScene[];
  auditioningId: CharacterId | null;
  playingAuditionId: CharacterId | null;
  onAuditionCharacter: (characterId: CharacterId) => void;
  onStopAudition: () => void;
}

export function CastView({
  scenes,
  auditioningId,
  playingAuditionId,
  onAuditionCharacter,
  onStopAudition,
}: CastViewProps) {
  const getLineCount = (characterId: CharacterId) =>
    scenes.reduce(
      (sum, scene) =>
        sum + scene.lines.filter((line) => line.characterId === characterId).length,
      0,
    );

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-10 pb-28 space-y-8">
      <div className="border-b border-[#D9D1C3] pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium tracking-[0.14em] text-[#78350F] uppercase">
            Voice Assignment · Locked Across All Nine Scenes
          </p>
          <h1 className="font-display text-4xl font-semibold text-[#1C1917]">
            Twelve-Voice Stage Cast
          </h1>
          <p className="text-sm leading-relaxed text-[#57534E]">
            Every character keeps an identical voice persona throughout the entire
            drama. Manthara is distinctly elderly and sharper than mature Queen
            Kaikeyi; zero additional speakers or narrators are introduced.
          </p>
        </div>
        <p className="text-xs text-[#78716C] shrink-0">
          Natural Andhra Telugu · Spoken acting only
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-0 border-t border-[#D9D1C3]">
        {CAST_PROFILES.map((actor) => {
          const isLoading = auditioningId === actor.id;
          const isPlaying = playingAuditionId === actor.id;
          const count = getLineCount(actor.id);

          return (
            <article
              key={actor.id}
              className="py-6 border-b border-[#D9D1C3] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span className="font-mono text-xs text-[#78716C] tabular-nums">
                      {String(actor.number).padStart(2, "0")}
                    </span>
                    <h2 className="font-display text-2xl font-semibold text-[#1C1917] truncate">
                      {actor.name}
                    </h2>
                    <span className="font-telugu text-sm text-[#57534E] shrink-0">
                      {actor.teluguName}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#57534E]">
                  <span style={{ color: actor.accentHex }} className="font-medium">
                    {actor.voiceQuality}
                  </span>
                  <span aria-hidden="true" className="mx-1.5 text-[#A8A29E]">·</span>
                  <span className="tabular-nums">{count} lines</span>
                </p>

                <p className="font-telugu text-sm leading-[1.7] text-[#44403C]">
                  “{actor.sampleTeluguLine}”
                </p>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-[#78716C] italic">
                  {actor.sampleEmotion}
                </span>

                {isPlaying ? (
                  <button
                    type="button"
                    onClick={onStopAudition}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1C1917] rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAuditionCharacter(actor.id)}
                    disabled={isLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] border border-[#D9D1C3] hover:border-[#9A3412] hover:text-[#9A3412] disabled:opacity-50 rounded-md transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    {isLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Play className="w-3 h-3 fill-current" />
                    )}
                    {isLoading ? "Generating..." : "Audition Voice"}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
