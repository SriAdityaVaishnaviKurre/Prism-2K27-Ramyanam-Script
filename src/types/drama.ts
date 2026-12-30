export type CharacterId =
  | "rama"
  | "sita"
  | "lakshmana"
  | "ravana"
  | "hanuman"
  | "dasharatha"
  | "kaikeyi"
  | "surpanakha"
  | "maricha"
  | "jatayu"
  | "vibhishana"
  | "manthara";

export type SceneSfxCue =
  | "none"
  | "bow-snap"
  | "hall-breeze"
  | "forest-wind"
  | "footsteps"
  | "ocean-waves"
  | "fire-crackle"
  | "thunder-rumble";

export interface CharacterProfile {
  id: CharacterId;
  number: number;
  name: string;
  teluguName: string;
  gender: "male" | "female";
  voice: string;
  fallbackVoice: "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr";
  roleSummary: string;
  voiceQuality: string;
  voicePersona: string;
  sampleTeluguLine: string;
  sampleEmotion: string;
  accentHex: string;
}

export interface DialogueLine {
  id: string;
  characterId: CharacterId;
  emotion: string;
  text: string;
  pauseAfterMs: number;
  sfxBefore?: SceneSfxCue;
}

export interface DramaScene {
  id: string;
  sceneNumber: number;
  title: string;
  teluguTitle: string;
  setting: string;
  synopsis: string;
  artworkPath: string;
  artworkAlt: string;
  transitionSfx: SceneSfxCue;
  lines: DialogueLine[];
}

export type AudioStatus = "idle" | "generating" | "ready" | "error";

export interface GeneratedAudioEntry {
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  usedVoice?: string;
}

export type WorkspaceTab = "stage" | "scenes" | "cast" | "script";
