import type { SceneSfxCue } from "../types/drama";

const TARGET_SAMPLE_RATE = 24000;

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Extracts raw 16-bit LE mono PCM samples and sample rate from a WAV file buffer.
 * Safely walks RIFF chunks instead of assuming a fixed 44-byte offset.
 */
export function extractWavPcm(wavBytes: Uint8Array): { samples: Int16Array; sampleRate: number } {
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);

  // Check RIFF header
  if (
    wavBytes.byteLength >= 44 &&
    view.getUint32(0, false) === 0x52494646 && // "RIFF"
    view.getUint32(8, false) === 0x57415645 // "WAVE"
  ) {
    let offset = 12;
    let sampleRate = TARGET_SAMPLE_RATE;
    let dataOffset = 44;
    let dataLength = wavBytes.byteLength - 44;

    while (offset + 8 <= wavBytes.byteLength) {
      const chunkId = view.getUint32(offset, false);
      const chunkSize = view.getUint32(offset + 4, true);
      if (chunkId === 0x666d7420) {
        // "fmt "
        sampleRate = view.getUint32(offset + 12, true) || TARGET_SAMPLE_RATE;
      } else if (chunkId === 0x64617461) {
        // "data"
        dataOffset = offset + 8;
        dataLength = Math.min(chunkSize, wavBytes.byteLength - dataOffset);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    const alignedLength = dataLength - (dataLength % 2);
    const sampleCount = alignedLength / 2;
    const samples = new Int16Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      samples[i] = view.getInt16(dataOffset + i * 2, true);
    }
    return { samples, sampleRate };
  }

  // Fallback: treat buffer as headerless 16-bit LE PCM
  const alignedLength = wavBytes.byteLength - (wavBytes.byteLength % 2);
  const sampleCount = alignedLength / 2;
  const samples = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = view.getInt16(i * 2, true);
  }
  return { samples, sampleRate: TARGET_SAMPLE_RATE };
}

/**
 * Generates subtle, non-musical environmental transition audio (no instruments, no melody, no music).
 * Peak amplitude kept intentionally gentle so spoken Telugu dialogue stays front and clear.
 */
export function synthesizeSubtleSfxPcm(cue: SceneSfxCue, sampleRate = TARGET_SAMPLE_RATE): Int16Array {
  if (cue === "none") return new Int16Array(0);

  let durationSec = 1.2;
  if (cue === "bow-snap") durationSec = 0.75;
  if (cue === "ocean-waves") durationSec = 1.9;
  if (cue === "thunder-rumble") durationSec = 1.8;
  if (cue === "fire-crackle") durationSec = 1.5;
  if (cue === "forest-wind") durationSec = 1.5;
  if (cue === "footsteps") durationSec = 1.1;
  if (cue === "hall-breeze") durationSec = 1.0;

  const length = Math.floor(durationSec * sampleRate);
  const out = new Int16Array(length);

  // Deterministic pseudo-random noise for clean reproducible sound cues
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  let lpState = 0;
  let lpState2 = 0;

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const progress = i / length;
    const fadeEnv = Math.sin(Math.PI * progress);
    let sample = 0;

    if (cue === "hall-breeze" || cue === "forest-wind") {
      const noise = nextRand();
      lpState = lpState * 0.965 + noise * 0.035;
      lpState2 = lpState2 * 0.95 + lpState * 0.05;
      const gust = 0.65 + 0.35 * Math.sin(t * 2.1);
      sample = lpState2 * fadeEnv * gust * 0.35;
    } else if (cue === "ocean-waves") {
      const noise = nextRand();
      lpState = lpState * 0.985 + noise * 0.015;
      const swell = Math.pow(Math.sin(Math.PI * progress), 1.4);
      sample = lpState * swell * 0.65;
    } else if (cue === "fire-crackle") {
      const noise = nextRand();
      lpState = lpState * 0.94 + noise * 0.06;
      const pop = Math.abs(noise) > 0.985 ? noise * 0.32 : 0;
      sample = (lpState * 0.28 + pop) * fadeEnv;
    } else if (cue === "thunder-rumble") {
      const noise = nextRand();
      lpState = lpState * 0.992 + noise * 0.008;
      const attack = Math.min(1, t / 0.12);
      const decay = Math.exp(-t * 1.65);
      sample = lpState * attack * decay * 1.15;
    } else if (cue === "bow-snap") {
      // Non-musical crisp wooden crack + muted air thud
      const crack = t < 0.08 ? nextRand() * Math.exp(-t * 55) * 0.45 : 0;
      const thud = Math.sin(2 * Math.PI * (92 - t * 60) * t) * Math.exp(-t * 14) * 0.18;
      sample = crack + thud;
    } else if (cue === "footsteps") {
      // Two soft gravel footsteps
      const step1 = Math.max(0, 1 - Math.abs(t - 0.25) / 0.07);
      const step2 = Math.max(0, 1 - Math.abs(t - 0.68) / 0.07);
      const noise = nextRand();
      lpState = lpState * 0.85 + noise * 0.15;
      sample = lpState * (step1 + step2) * 0.22;
    }

    const clamped = Math.max(-0.22, Math.min(0.22, sample));
    out[i] = Math.round(clamped * 32767);
  }

  return out;
}

export function encodeWavBlob(samples: Int16Array, sampleRate = TARGET_SAMPLE_RATE): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(offset, samples[i], true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export function estimateWavDurationSec(base64: string): number {
  const bytes = base64ToUint8Array(base64);
  const { samples, sampleRate } = extractWavPcm(bytes);
  return sampleRate > 0 ? samples.length / sampleRate : 0;
}

export function createWavObjectUrl(base64: string, mimeType = "audio/wav"): string {
  const bytes = base64ToUint8Array(base64);
  const arrayBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([arrayBuf], { type: mimeType });
  return URL.createObjectURL(blob);
}

export interface StitchSegment {
  audioBase64: string;
  pauseAfterMs: number;
  sfxBefore?: SceneSfxCue;
}

export function stitchSegmentsToWavBlob(
  segments: StitchSegment[],
  includeSfx: boolean,
): { blob: Blob; durationSec: number } {
  const chunks: Int16Array[] = [];
  let totalSamples = 0;

  for (const seg of segments) {
    if (includeSfx && seg.sfxBefore && seg.sfxBefore !== "none") {
      const sfx = synthesizeSubtleSfxPcm(seg.sfxBefore, TARGET_SAMPLE_RATE);
      if (sfx.length > 0) {
        chunks.push(sfx);
        totalSamples += sfx.length;
        // Brief 200ms room silence after transition effect
        const postSfxSilence = new Int16Array(Math.floor(TARGET_SAMPLE_RATE * 0.2));
        chunks.push(postSfxSilence);
        totalSamples += postSfxSilence.length;
      }
    }

    const bytes = base64ToUint8Array(seg.audioBase64);
    const { samples, sampleRate } = extractWavPcm(bytes);

    if (sampleRate === TARGET_SAMPLE_RATE) {
      chunks.push(samples);
      totalSamples += samples.length;
    } else {
      // Simple linear resample to 24kHz if ever needed
      const ratio = sampleRate / TARGET_SAMPLE_RATE;
      const newLen = Math.floor(samples.length / ratio);
      const resampled = new Int16Array(newLen);
      for (let i = 0; i < newLen; i++) {
        const srcIdx = Math.min(samples.length - 1, Math.floor(i * ratio));
        resampled[i] = samples[srcIdx];
      }
      chunks.push(resampled);
      totalSamples += resampled.length;
    }

    const pauseSamples = Math.max(0, Math.floor((TARGET_SAMPLE_RATE * seg.pauseAfterMs) / 1000));
    if (pauseSamples > 0) {
      chunks.push(new Int16Array(pauseSamples));
      totalSamples += pauseSamples;
    }
  }

  const merged = new Int16Array(totalSamples);
  let cursor = 0;
  for (const chunk of chunks) {
    merged.set(chunk, cursor);
    cursor += chunk.length;
  }

  return {
    blob: encodeWavBlob(merged, TARGET_SAMPLE_RATE),
    durationSec: totalSamples / TARGET_SAMPLE_RATE,
  };
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function estimateLineDurationSec(text: string, pauseAfterMs: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // Clear conversational Andhra Telugu stage delivery ~1.9 words/sec + pause
  return Math.max(2.6, words / 1.9 + pauseAfterMs / 1000);
}
