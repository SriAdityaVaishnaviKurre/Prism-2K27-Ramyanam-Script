import { Download, Loader2, RotateCcw, Upload } from "lucide-react";
import { useState } from "react";
import { CAST_PROFILES } from "../data/cast";
import type { CharacterId, DialogueLine, DramaScene } from "../types/drama";

interface ScriptViewProps {
  scenes: DramaScene[];
  onReplaceSceneLines: (sceneId: string, lines: DialogueLine[]) => void;
  onReplaceAllScenes: (importedScenes: DramaScene[]) => void;
  onResetDefaultScript: () => void;
}

function matchSpeakerToCharacterId(rawName: string): CharacterId | null {
  const cleaned = rawName.trim().toLowerCase().replace(/[^a-z\u0c00-\u0c7f\s]/g, "");
  for (const profile of CAST_PROFILES) {
    if (
      cleaned === profile.id ||
      cleaned === profile.name.toLowerCase() ||
      cleaned.includes(profile.id) ||
      cleaned.includes(profile.name.toLowerCase()) ||
      cleaned === profile.teluguName ||
      cleaned.includes(profile.teluguName)
    ) {
      return profile.id;
    }
  }
  // Extra common Telugu shorthand spellings
  if (cleaned.includes("రామ") || cleaned.includes("శ్రీరామ")) return "rama";
  if (cleaned.includes("సీత")) return "sita";
  if (cleaned.includes("లక్ష్మణ")) return "lakshmana";
  if (cleaned.includes("రావణ")) return "ravana";
  if (cleaned.includes("హనుమ") || cleaned.includes("ఆంజనేయ")) return "hanuman";
  if (cleaned.includes("దశరథ")) return "dasharatha";
  if (cleaned.includes("కైకేయ")) return "kaikeyi";
  if (cleaned.includes("శూర్పణఖ")) return "surpanakha";
  if (cleaned.includes("మారీచ")) return "maricha";
  if (cleaned.includes("జటాయు")) return "jatayu";
  if (cleaned.includes("విభీషణ")) return "vibhishana";
  if (cleaned.includes("మంధర")) return "manthara";
  return null;
}

export function ScriptView({
  scenes,
  onReplaceSceneLines,
  onReplaceAllScenes,
  onResetDefaultScript,
}: ScriptViewProps) {
  const [targetSceneId, setTargetSceneId] = useState<string>(scenes[0]?.id ?? "scene-1");
  const [rawText, setRawText] = useState("");
  const [importMode, setImportMode] = useState<"scene" | "full">("scene");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleVerbatimImport = () => {
    setErrorMessage(null);
    setStatusMessage(null);
    const trimmed = rawText.trim();
    if (!trimmed) {
      setErrorMessage("Please paste your Telugu dialogue lines first.");
      return;
    }

    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsedLines: DialogueLine[] = [];
    const unrecognized: string[] = [];

    lines.forEach((row, idx) => {
      const sepMatch = row.match(/^([^:：\-–]+)[:：]\s*(.+)$/);
      if (!sepMatch) return;
      const speakerRaw = sepMatch[1].trim();
      const dialogue = sepMatch[2].trim();
      const charId = matchSpeakerToCharacterId(speakerRaw);
      if (!charId) {
        unrecognized.push(speakerRaw);
        return;
      }
      if (!dialogue) return;

      parsedLines.push({
        id: `${targetSceneId}-custom-${Date.now()}-${idx}`,
        characterId: charId,
        emotion: "Natural spoken Telugu dialogue",
        text: dialogue,
        pauseAfterMs: 480,
      });
    });

    if (parsedLines.length === 0) {
      setErrorMessage(
        "No valid 'Speaker: Dialogue' lines found using the 12 cast names. You can also try Smart Structure Parse.",
      );
      return;
    }

    onReplaceSceneLines(targetSceneId, parsedLines);
    const targetName = scenes.find((s) => s.id === targetSceneId)?.title ?? "selected scene";
    const warning =
      unrecognized.length > 0
        ? ` Ignored unrecognized speakers: ${Array.from(new Set(unrecognized)).join(", ")}.`
        : "";
    setStatusMessage(
      `Imported ${parsedLines.length} verbatim Telugu dialogue lines into ${targetName}.${warning}`,
    );
    setRawText("");
  };

  const handleSmartParse = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!rawText.trim()) {
      setErrorMessage("Please paste your supplied Telugu Ramayanam script first.");
      return;
    }

    setIsParsing(true);
    try {
      const response = await fetch("/api/script/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawScript: rawText.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to structure script.");
      }

      const parsedScenes = Array.isArray(data.scenes) ? data.scenes : [];
      if (parsedScenes.length === 0) {
        throw new Error("Parser did not find structured dialogue lines in the pasted text.");
      }

      if (importMode === "scene") {
        const first = parsedScenes[0];
        const validLines: DialogueLine[] = (first.lines || [])
          .map((l: { characterId?: string; emotion?: string; text?: string }, idx: number) => {
            const matched = matchSpeakerToCharacterId(l.characterId || "");
            if (!matched || !l.text?.trim()) return null;
            return {
              id: `${targetSceneId}-parsed-${Date.now()}-${idx}`,
              characterId: matched,
              emotion: l.emotion?.trim() || "Natural spoken Telugu dialogue",
              text: l.text.trim(),
              pauseAfterMs: 480,
            };
          })
          .filter(Boolean) as DialogueLine[];

        if (validLines.length === 0) {
          throw new Error("No dialogue lines matched the 12 cast voices.");
        }
        onReplaceSceneLines(targetSceneId, validLines);
        setStatusMessage(`Structured and imported ${validLines.length} verbatim lines.`);
      } else {
        const nextScenes: DramaScene[] = scenes.map((existing, idx) => {
          const matchedScene = parsedScenes[idx];
          if (!matchedScene || !Array.isArray(matchedScene.lines)) return existing;
          const validLines: DialogueLine[] = matchedScene.lines
            .map((l: { characterId?: string; emotion?: string; text?: string }, lineIdx: number) => {
              const matched = matchSpeakerToCharacterId(l.characterId || "");
              if (!matched || !l.text?.trim()) return null;
              return {
                id: `${existing.id}-parsed-${Date.now()}-${lineIdx}`,
                characterId: matched,
                emotion: l.emotion?.trim() || "Natural spoken Telugu dialogue",
                text: l.text.trim(),
                pauseAfterMs: 480,
              };
            })
            .filter(Boolean) as DialogueLine[];

          return validLines.length > 0
            ? { ...existing, lines: validLines }
            : existing;
        });
        onReplaceAllScenes(nextScenes);
        setStatusMessage(
          `Updated script across ${Math.min(parsedScenes.length, scenes.length)} scenes in exact original order.`,
        );
      }
      setRawText("");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to parse script.");
    } finally {
      setIsParsing(false);
    }
  };

  const handleExportTxt = () => {
    const output = scenes
      .map((scene) => {
        const header = `Scene ${scene.sceneNumber}: ${scene.title} (${scene.teluguTitle})\n${"-".repeat(52)}`;
        const body = scene.lines
          .map((l) => {
            const actor = CAST_PROFILES.find((p) => p.id === l.characterId);
            return `${actor?.name ?? l.characterId}: ${l.text}`;
          })
          .join("\n");
        return `${header}\n${body}`;
      })
      .join("\n\n");

    const blob = new Blob([output], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "prism-2k27-telugu-ramayanam-script.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[960px] mx-auto px-5 sm:px-8 pt-10 pb-28 space-y-8">
      <div className="border-b border-[#D9D1C3] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-[0.14em] text-[#78350F] uppercase">
            Verbatim Screenplay Workspace
          </p>
          <h1 className="font-display text-4xl font-semibold text-[#1C1917]">
            Script Import & Management
          </h1>
          <p className="text-sm text-[#57534E] max-w-2xl leading-relaxed">
            Paste your supplied Telugu Ramayanam script in exact original order.
            Dialogues are kept verbatim without skipping, rewriting, or inventing
            extra speakers.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportTxt}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#1C1917] border border-[#D9D1C3] hover:border-[#1C1917] rounded-md transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export Script (.txt)
        </button>
      </div>

      {/* Mode segmented selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setImportMode("scene")}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              importMode === "scene"
                ? "bg-white text-[#1C1917] shadow-sm"
                : "text-[#57534E] hover:text-[#1C1917]"
            }`}
          >
            Replace Single Scene
          </button>
          <button
            type="button"
            onClick={() => setImportMode("full")}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              importMode === "full"
                ? "bg-white text-[#1C1917] shadow-sm"
                : "text-[#57534E] hover:text-[#1C1917]"
            }`}
          >
            Import Full 9-Scene Script
          </button>
        </div>

        {importMode === "scene" && (
          <label className="flex items-center gap-2 text-xs text-[#57534E]">
            <span>Target Scene</span>
            <select
              value={targetSceneId}
              onChange={(e) => setTargetSceneId(e.target.value)}
              className="px-3 py-1.5 bg-white border border-[#D9D1C3] rounded-md text-xs text-[#1C1917] focus:outline-none focus:border-[#9A3412]"
            >
              {scenes.map((scene) => (
                <option key={scene.id} value={scene.id}>
                  {String(scene.sceneNumber).padStart(2, "0")}. {scene.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* Paste box */}
      <div className="space-y-3">
        <label className="block text-xs font-medium text-[#57534E]">
          Paste Telugu script (supports English or Telugu speaker names like{" "}
          <span className="font-mono text-[#1C1917]">Rama:</span> or{" "}
          <span className="font-telugu text-[#1C1917]">శ్రీరాముడు:</span>)
        </label>
        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={11}
          placeholder={`Rama: లక్ష్మణా, కోపం మనిషి విచక్షణను కప్పేస్తుంది. ధర్మం ఏమిటో ఆలోచించి అడుగు వేద్దాం.\nLakshmana: అన్నా, నీ మాటే నాకు శిరోధార్యం!\nSita: స్వామీ, ప్రతి అడుగులోనూ నేను మీ వెంటే ఉంటాను.`}
          className="w-full p-4 bg-white border border-[#D9D1C3] rounded-md font-telugu text-[15px] leading-[1.75] text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#9A3412]"
        />

        {errorMessage && (
          <p className="text-xs text-[#9A3412] font-medium">{errorMessage}</p>
        )}
        {statusMessage && (
          <p className="text-xs text-[#14532D] font-medium">{statusMessage}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="flex flex-wrap items-center gap-3">
            {importMode === "scene" && (
              <button
                type="button"
                onClick={handleVerbatimImport}
                disabled={isParsing}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#FBF9F5] bg-[#9A3412] hover:bg-[#7C2D12] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Verbatim Lines
              </button>
            )}

            <button
              type="button"
              onClick={handleSmartParse}
              disabled={isParsing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#1C1917] border border-[#1C1917] hover:bg-[#1C1917] hover:text-[#FBF9F5] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              {isParsing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isParsing ? "Structuring Script..." : "Smart Structure Parse"}
            </button>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 text-xs text-[#78716C] hover:text-[#9A3412] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Default 9-Scene Script
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#57534E]">Reset all scenes?</span>
              <button
                type="button"
                onClick={() => {
                  onResetDefaultScript();
                  setConfirmReset(false);
                  setStatusMessage("Restored the built-in 9-scene Andhra Telugu Ramayanam script.");
                }}
                className="font-semibold text-[#9A3412] underline cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="text-[#57534E] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Permitted speaker mapping reference */}
      <section className="border-t border-[#D9D1C3] pt-6 space-y-3">
        <h2 className="font-display text-2xl font-semibold text-[#1C1917]">
          Accepted Cast Identifiers (12 Voices Only)
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-2 text-xs text-[#57534E]">
          {CAST_PROFILES.map((p) => (
            <div key={p.id} className="flex items-baseline gap-1.5">
              <span className="font-mono text-[#78716C]">{String(p.number).padStart(2, "0")}.</span>
              <span className="font-medium text-[#1C1917]">{p.name}</span>
              <span className="font-telugu text-[#78716C]">{p.teluguName}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
