import { AlertCircle, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AudioTransportBar } from "./components/AudioTransportBar";
import { CastView } from "./components/CastView";
import { Header } from "./components/Header";
import { ScenesView } from "./components/ScenesView";
import { ScriptView } from "./components/ScriptView";
import { StageView } from "./components/StageView";
import { CAST_BY_ID } from "./data/cast";
import { DEFAULT_SCENES } from "./data/script";
import {
  createWavObjectUrl,
  estimateWavDurationSec,
  stitchSegmentsToWavBlob,
  type StitchSegment,
} from "./lib/audioStitcher";
import type {
  AudioStatus,
  CharacterId,
  DialogueLine,
  DramaScene,
  GeneratedAudioEntry,
  WorkspaceTab,
} from "./types/drama";

const STORAGE_SCRIPT_KEY = "prism2k27_ramayanam_scenes_v1";
const STORAGE_SFX_KEY = "prism2k27_ramayanam_sfx_v1";

interface TimelineCue {
  sceneId: string;
  lineId: string;
  startSec: number;
  endSec: number;
}

export default function App() {
  const [scenes, setScenes] = useState<DramaScene[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SCRIPT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DramaScene[];
        if (Array.isArray(parsed) && parsed.length === 9) {
          return parsed;
        }
      }
    } catch {
      // Fall back to default script
    }
    return DEFAULT_SCENES;
  });

  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_SFX_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("stage");
  const [activeSceneId, setActiveSceneId] = useState<string>(scenes[0]?.id ?? "scene-1");

  const [audioMap, setAudioMap] = useState<Record<string, GeneratedAudioEntry>>({});
  const [statusMap, setStatusMap] = useState<Record<string, AudioStatus>>({});
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [isBatchGenerating, setIsBatchGenerating] = useState(false);
  const [batchProgressText, setBatchProgressText] = useState("");
  const cancelBatchRef = useRef(false);

  // Playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentObjectUrlRef = useRef<string | null>(null);
  const timelineCuesRef = useRef<TimelineCue[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [isExportingMaster, setIsExportingMaster] = useState(false);

  // Cast audition state
  const [auditioningId, setAuditioningId] = useState<CharacterId | null>(null);
  const [playingAuditionId, setPlayingAuditionId] = useState<CharacterId | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SCRIPT_KEY, JSON.stringify(scenes));
    } catch {
      // Ignore quota errors
    }
  }, [scenes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SFX_KEY, String(sfxEnabled));
    } catch {
      // Ignore
    }
  }, [sfxEnabled]);

  // Create shared HTMLAudioElement once
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    audioRef.current = audio;

    const handleTimeUpdate = () => {
      const t = audio.currentTime;
      setCurrentTimeSec(t);
      const cue = timelineCuesRef.current.find((c) => t >= c.startSec && t < c.endSec);
      if (cue) {
        setActiveLineId(cue.lineId);
        setActiveSceneId(cue.sceneId);
      }
    };

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationSec(audio.duration);
      }
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setPlayingAuditionId(null);
      setCurrentTimeSec(0);
    };

    const handleError = () => {
      setIsPlaying(false);
      setPlayingAuditionId(null);
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);

    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      if (currentObjectUrlRef.current) {
        URL.revokeObjectURL(currentObjectUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const stopAudioPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
    }
    setIsPlaying(false);
    setPlayingAuditionId(null);
  }, []);

  const loadAndPlayBlobUrl = useCallback(
    async (url: string, cues: TimelineCue[], knownDuration?: number) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (currentObjectUrlRef.current && currentObjectUrlRef.current !== url) {
        URL.revokeObjectURL(currentObjectUrlRef.current);
      }
      currentObjectUrlRef.current = url;
      timelineCuesRef.current = cues;

      audio.src = url;
      audio.playbackRate = playbackRate;
      audio.currentTime = 0;
      setCurrentTimeSec(0);
      if (knownDuration) setDurationSec(knownDuration);
      if (cues.length > 0) {
        setActiveLineId(cues[0].lineId);
        setActiveSceneId(cues[0].sceneId);
      }

      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    },
    [playbackRate],
  );

  // Call backend Gemini 3.8 Flash TTS endpoint for a single dialogue line
  const synthesizeLine = useCallback(
    async (line: DialogueLine): Promise<GeneratedAudioEntry> => {
      const actor = CAST_BY_ID[line.characterId];
      setStatusMap((prev) => ({ ...prev, [line.id]: "generating" }));
      setErrorMap((prev) => {
        const next = { ...prev };
        delete next[line.id];
        return next;
      });

      const response = await fetch("/api/tts/line", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterId: actor.id,
          speakerName: actor.name,
          voice: actor.voice,
          fallbackVoice: actor.fallbackVoice,
          voicePersona: actor.voicePersona,
          emotion: line.emotion,
          text: line.text,
          pauseMs: line.pauseAfterMs,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.audioBase64) {
        const msg = data.error || "Failed to generate speech audio.";
        setStatusMap((prev) => ({ ...prev, [line.id]: "error" }));
        setErrorMap((prev) => ({ ...prev, [line.id]: msg }));
        throw new Error(msg);
      }

      const duration = estimateWavDurationSec(data.audioBase64);
      const entry: GeneratedAudioEntry = {
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || "audio/wav",
        durationSec: duration,
        usedVoice: data.usedVoice,
      };

      setAudioMap((prev) => ({ ...prev, [line.id]: entry }));
      setStatusMap((prev) => ({ ...prev, [line.id]: "ready" }));
      return entry;
    },
    [],
  );

  const runBatchSynthesis = useCallback(
    async (targets: Array<{ scene: DramaScene; line: DialogueLine }>, label: string) => {
      if (targets.length === 0) return;
      cancelBatchRef.current = false;
      setIsBatchGenerating(true);
      setGlobalError(null);

      let completed = 0;
      const total = targets.length;
      setBatchProgressText(`${label}: 0 / ${total}`);

      // Controlled concurrency (2 parallel requests) for speed without spiking rate limits
      const concurrency = 2;
      let cursor = 0;

      const worker = async () => {
        while (!cancelBatchRef.current) {
          const idx = cursor++;
          if (idx >= targets.length) break;
          const item = targets[idx];
          try {
            await synthesizeLine(item.line);
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Speech synthesis failed.";
            setGlobalError(msg);
            // Stop batch early on key/auth/quota failures so we don't spam failing requests
            if (
              msg.toLowerCase().includes("api key") ||
              msg.toLowerCase().includes("quota") ||
              msg.toLowerCase().includes("403")
            ) {
              cancelBatchRef.current = true;
              break;
            }
          } finally {
            completed++;
            setBatchProgressText(`${label}: ${completed} / ${total}`);
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker));
      setIsBatchGenerating(false);
      setBatchProgressText("");
    },
    [synthesizeLine],
  );

  const handleGenerateFullDrama = useCallback(() => {
    const missing: Array<{ scene: DramaScene; line: DialogueLine }> = [];
    for (const scene of scenes) {
      for (const line of scene.lines) {
        if (!audioMap[line.id]) {
          missing.push({ scene, line });
        }
      }
    }
    void runBatchSynthesis(missing, "Generating Full Drama");
  }, [scenes, audioMap, runBatchSynthesis]);

  const handleGenerateScene = useCallback(
    (sceneId: string) => {
      const scene = scenes.find((s) => s.id === sceneId);
      if (!scene) return;
      const missing = scene.lines
        .filter((l) => !audioMap[l.id])
        .map((line) => ({ scene, line }));
      void runBatchSynthesis(missing, `Scene ${scene.sceneNumber}`);
    },
    [scenes, audioMap, runBatchSynthesis],
  );

  const handleStopBatch = useCallback(() => {
    cancelBatchRef.current = true;
    setBatchProgressText("Stopping after active line...");
  }, []);

  const buildStitchedTimeline = useCallback(
    (targetScenes: DramaScene[]) => {
      const segments: StitchSegment[] = [];
      const cues: TimelineCue[] = [];
      let cursorSec = 0;

      targetScenes.forEach((scene, sIdx) => {
        scene.lines.forEach((line, lIdx) => {
          const entry = audioMap[line.id];
          if (!entry) return;
          const sfxBefore =
            sfxEnabled && (lIdx === 0 && sIdx > 0 ? scene.transitionSfx : line.sfxBefore);
          const sfxOffsetSec = sfxBefore && sfxBefore !== "none" ? 1.4 : 0;

          segments.push({
            audioBase64: entry.audioBase64,
            pauseAfterMs: line.pauseAfterMs,
            sfxBefore: sfxBefore || undefined,
          });

          const startSec = cursorSec + sfxOffsetSec;
          const endSec = startSec + entry.durationSec + line.pauseAfterMs / 1000;
          cues.push({
            sceneId: scene.id,
            lineId: line.id,
            startSec: cursorSec,
            endSec,
          });
          cursorSec = endSec;
        });
      });

      return { segments, cues };
    },
    [audioMap, sfxEnabled],
  );

  const handlePlayScene = useCallback(
    (sceneId: string) => {
      const scene = scenes.find((s) => s.id === sceneId);
      if (!scene) return;
      const { segments, cues } = buildStitchedTimeline([scene]);
      if (segments.length === 0) return;

      const { blob, durationSec: stitchedDur } = stitchSegmentsToWavBlob(segments, sfxEnabled);
      const url = URL.createObjectURL(blob);
      setPlayingAuditionId(null);
      void loadAndPlayBlobUrl(url, cues, stitchedDur);
    },
    [scenes, buildStitchedTimeline, sfxEnabled, loadAndPlayBlobUrl],
  );

  const handlePlayFullDrama = useCallback(() => {
    const { segments, cues } = buildStitchedTimeline(scenes);
    if (segments.length === 0) return;
    const { blob, durationSec: stitchedDur } = stitchSegmentsToWavBlob(segments, sfxEnabled);
    const url = URL.createObjectURL(blob);
    setPlayingAuditionId(null);
    void loadAndPlayBlobUrl(url, cues, stitchedDur);
  }, [scenes, buildStitchedTimeline, sfxEnabled, loadAndPlayBlobUrl]);

  const handlePlayLine = useCallback(
    async (sceneId: string, line: DialogueLine) => {
      setGlobalError(null);
      try {
        const entry = audioMap[line.id] ?? (await synthesizeLine(line));
        const url = createWavObjectUrl(entry.audioBase64, entry.mimeType);
        setPlayingAuditionId(null);
        await loadAndPlayBlobUrl(
          url,
          [{ sceneId, lineId: line.id, startSec: 0, endSec: entry.durationSec }],
          entry.durationSec,
        );
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : "Could not play line.");
      }
    },
    [audioMap, synthesizeLine, loadAndPlayBlobUrl],
  );

  const handleRegenerateLine = useCallback(
    async (sceneId: string, line: DialogueLine) => {
      setGlobalError(null);
      try {
        const entry = await synthesizeLine(line);
        const url = createWavObjectUrl(entry.audioBase64, entry.mimeType);
        await loadAndPlayBlobUrl(
          url,
          [{ sceneId, lineId: line.id, startSec: 0, endSec: entry.durationSec }],
          entry.durationSec,
        );
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : "Could not regenerate line.");
      }
    },
    [synthesizeLine, loadAndPlayBlobUrl],
  );

  const handleAuditionCharacter = useCallback(
    async (characterId: CharacterId) => {
      const actor = CAST_BY_ID[characterId];
      setGlobalError(null);
      setAuditioningId(characterId);
      stopAudioPlayback();

      try {
        const response = await fetch("/api/tts/line", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            characterId: actor.id,
            speakerName: actor.name,
            voice: actor.voice,
            fallbackVoice: actor.fallbackVoice,
            voicePersona: actor.voicePersona,
            emotion: actor.sampleEmotion,
            text: actor.sampleTeluguLine,
          }),
        });
        const data = await response.json();
        if (!response.ok || !data.audioBase64) {
          throw new Error(data.error || "Unable to audition voice.");
        }
        const url = createWavObjectUrl(data.audioBase64, data.mimeType || "audio/wav");
        setPlayingAuditionId(characterId);
        await loadAndPlayBlobUrl(url, [], estimateWavDurationSec(data.audioBase64));
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : "Unable to audition voice.");
        setPlayingAuditionId(null);
      } finally {
        setAuditioningId(null);
      }
    },
    [stopAudioPlayback, loadAndPlayBlobUrl],
  );

  const handleDownloadSceneWav = useCallback(
    (sceneId: string) => {
      const scene = scenes.find((s) => s.id === sceneId);
      if (!scene) return;
      const { segments } = buildStitchedTimeline([scene]);
      if (segments.length === 0) return;
      const { blob } = stitchSegmentsToWavBlob(segments, sfxEnabled);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `prism-2k27-scene-${String(scene.sceneNumber).padStart(2, "0")}-${scene.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.wav`;
      a.click();
      URL.revokeObjectURL(url);
    },
    [scenes, buildStitchedTimeline, sfxEnabled],
  );

  const handleDownloadMasterWav = useCallback(() => {
    setIsExportingMaster(true);
    setTimeout(() => {
      try {
        const { segments } = buildStitchedTimeline(scenes);
        if (segments.length === 0) return;
        const { blob } = stitchSegmentsToWavBlob(segments, sfxEnabled);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "prism-2k27-telugu-ramayanam-master.wav";
        a.click();
        URL.revokeObjectURL(url);
      } finally {
        setIsExportingMaster(false);
      }
    }, 30);
  }, [scenes, buildStitchedTimeline, sfxEnabled]);

  const handleUpdateLine = useCallback(
    (sceneId: string, lineId: string, patch: Partial<DialogueLine>) => {
      setScenes((prev) =>
        prev.map((scene) =>
          scene.id !== sceneId
            ? scene
            : {
                ...scene,
                lines: scene.lines.map((line) =>
                  line.id !== lineId ? line : { ...line, ...patch },
                ),
              },
        ),
      );
      // Invalidate cached audio for that edited line if text or emotion changed
      if (patch.text !== undefined || patch.emotion !== undefined) {
        setAudioMap((prev) => {
          const next = { ...prev };
          delete next[lineId];
          return next;
        });
        setStatusMap((prev) => ({ ...prev, [lineId]: "idle" }));
      }
    },
    [],
  );

  const handleReplaceSceneLines = useCallback((sceneId: string, lines: DialogueLine[]) => {
    setScenes((prev) => prev.map((s) => (s.id === sceneId ? { ...s, lines } : s)));
  }, []);

  const handleReplaceAllScenes = useCallback((nextScenes: DramaScene[]) => {
    setScenes(nextScenes);
    setAudioMap({});
    setStatusMap({});
  }, []);

  const handleResetDefaultScript = useCallback(() => {
    setScenes(DEFAULT_SCENES);
    setAudioMap({});
    setStatusMap({});
    setErrorMap({});
    localStorage.removeItem(STORAGE_SCRIPT_KEY);
  }, []);

  const handleTogglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else if (audio.src) {
      void audio.play().then(() => setIsPlaying(true));
    } else {
      handlePlayFullDrama();
    }
  }, [isPlaying, handlePlayFullDrama]);

  const handleSeek = useCallback((timeSec: number) => {
    const audio = audioRef.current;
    if (!audio || !audio.src) return;
    audio.currentTime = timeSec;
    setCurrentTimeSec(timeSec);
  }, []);

  const handleJumpLine = useCallback(
    (delta: number) => {
      const flat: Array<{ sceneId: string; line: DialogueLine }> = [];
      for (const s of scenes) {
        for (const l of s.lines) {
          if (audioMap[l.id]) flat.push({ sceneId: s.id, line: l });
        }
      }
      if (flat.length === 0) return;
      const curIdx = flat.findIndex((item) => item.line.id === activeLineId);
      const nextIdx = Math.max(0, Math.min(flat.length - 1, (curIdx === -1 ? 0 : curIdx) + delta));
      const target = flat[nextIdx];
      void handlePlayLine(target.sceneId, target.line);
    },
    [scenes, audioMap, activeLineId, handlePlayLine],
  );

  const handleCyclePlaybackRate = useCallback(() => {
    setPlaybackRate((prev) => {
      if (prev === 0.9) return 1;
      if (prev === 1) return 1.15;
      return 0.9;
    });
  }, []);

  const { totalLinesCount, readyLinesCount, currentScene, currentLine } = useMemo(() => {
    const total = scenes.reduce((sum, s) => sum + s.lines.length, 0);
    const ready = scenes.reduce(
      (sum, s) => sum + s.lines.filter((l) => Boolean(audioMap[l.id])).length,
      0,
    );
    const foundScene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;
    const foundLine = foundScene?.lines.find((l) => l.id === activeLineId) ?? null;
    return {
      totalLinesCount: total,
      readyLinesCount: ready,
      currentScene: foundScene,
      currentLine: foundLine,
    };
  }, [scenes, audioMap, activeSceneId, activeLineId]);

  const allReady = totalLinesCount > 0 && readyLinesCount === totalLinesCount;

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917] flex flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isBatchGenerating={isBatchGenerating}
        onGenerateFullDrama={handleGenerateFullDrama}
        onStopBatch={handleStopBatch}
        allReady={allReady}
        onPlayFullDrama={handlePlayFullDrama}
      />

      {globalError && (
        <div
          role="alert"
          className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 pt-4"
        >
          <div className="flex items-start justify-between gap-3 px-4 py-3 bg-[#FEF2F2] border border-[#FECACA] text-[#9A3412] text-xs rounded-md">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{globalError}</p>
            </div>
            <button
              type="button"
              onClick={() => setGlobalError(null)}
              aria-label="Dismiss error"
              className="p-0.5 hover:opacity-70 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeTab === "stage" && (
          <StageView
            scenes={scenes}
            audioMap={audioMap}
            statusMap={statusMap}
            isBatchGenerating={isBatchGenerating}
            batchProgressText={batchProgressText}
            sfxEnabled={sfxEnabled}
            onToggleSfx={() => setSfxEnabled((prev) => !prev)}
            onGenerateFullDrama={handleGenerateFullDrama}
            onPlayFullDrama={handlePlayFullDrama}
            onOpenScene={(id) => {
              setActiveSceneId(id);
              setActiveTab("scenes");
            }}
            onGenerateScene={handleGenerateScene}
            onPlayScene={handlePlayScene}
            onDownloadMasterWav={handleDownloadMasterWav}
            onOpenScriptImport={() => setActiveTab("script")}
            activeSceneId={activeSceneId}
            isExportingMaster={isExportingMaster}
          />
        )}

        {activeTab === "scenes" && (
          <ScenesView
            scenes={scenes}
            activeSceneId={activeSceneId}
            onSelectScene={setActiveSceneId}
            audioMap={audioMap}
            statusMap={statusMap}
            errorMap={errorMap}
            activeLineId={activeLineId}
            isBatchGenerating={isBatchGenerating}
            onGenerateScene={handleGenerateScene}
            onPlayScene={handlePlayScene}
            onDownloadSceneWav={handleDownloadSceneWav}
            onPlayLine={handlePlayLine}
            onRegenerateLine={handleRegenerateLine}
            onUpdateLine={handleUpdateLine}
          />
        )}

        {activeTab === "cast" && (
          <CastView
            scenes={scenes}
            auditioningId={auditioningId}
            playingAuditionId={playingAuditionId}
            onAuditionCharacter={handleAuditionCharacter}
            onStopAudition={stopAudioPlayback}
          />
        )}

        {activeTab === "script" && (
          <ScriptView
            scenes={scenes}
            onReplaceSceneLines={handleReplaceSceneLines}
            onReplaceAllScenes={handleReplaceAllScenes}
            onResetDefaultScript={handleResetDefaultScript}
          />
        )}
      </main>

      <AudioTransportBar
        currentScene={currentScene}
        currentLine={currentLine}
        isPlaying={isPlaying}
        currentTimeSec={currentTimeSec}
        durationSec={durationSec}
        playbackRate={playbackRate}
        readyLinesCount={readyLinesCount}
        totalLinesCount={totalLinesCount}
        isExportingMaster={isExportingMaster}
        onTogglePlayPause={handleTogglePlayPause}
        onPrevLine={() => handleJumpLine(-1)}
        onNextLine={() => handleJumpLine(1)}
        onSeek={handleSeek}
        onCyclePlaybackRate={handleCyclePlaybackRate}
        onDownloadMasterWav={handleDownloadMasterWav}
      />
    </div>
  );
}
