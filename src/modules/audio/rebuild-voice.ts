import { speechFeatures } from "./speech-features";

/**
 * Obnova glasu z modelom Sidon: prvi model iz posnetka prebere govor brez šuma in odmeva, drugi
 * (vokoder) iz tega znova sestavi zvok pri 48 kHz. Kosi se režejo v premorih med besedami.
 */
export const VOICE_RATE = 48000;
/** Okvir je 20 ms: toliko števil opiše govor med modeloma in toliko vzorcev ga predvaja. */
export const LATENT_SIZE = 1024;
export const FRAME_SAMPLES = 960;

const MIN_CHUNK = 7 * VOICE_RATE;
const MAX_CHUNK = 12 * VOICE_RATE;
/** Vokoder dela po 2 s, z 0,2 s sosednjega govora na vsaki strani. */
const PIECE = 100;
const CONTEXT = 10;
const FADE = 480;

export type VoiceModels = {
  /** Značilke [okvirji × 160] → govor [okvirji × 1024]. */
  read: (features: Float32Array, frames: number) => Promise<Float32Array>;
  /** Govor [okvirji × 1024] → zvok [okvirji × 960]. */
  speak: (latent: Float32Array, frames: number) => Promise<Float32Array>;
};

/**
 * Vrne očiščen glas enake dolžine in enake glasnosti po kosih. `onProgress` dobi število
 * dokončanih vzorcev (na koncu skupaj `samples.length`).
 */
export async function rebuildVoice(
  samples: Float32Array,
  models: VoiceModels,
  onProgress: (samples: number) => void = () => {},
): Promise<Float32Array> {
  const out = new Float32Array(samples.length);
  const input = fillSilence(samples);
  if (!input) {
    onProgress(samples.length);
    return out;
  }
  const cuts = cutPoints(samples);
  const chunk = async (start: number, end: number) => {
    const voice = await rebuildChunk(input.subarray(start, end), models);
    const gain = speechRms(samples.subarray(start, end)) / (speechRms(voice) || Infinity);
    const n = Math.min(voice.length, end - start);
    for (let j = 0; j < n; j++) {
      out[start + j] = voice[j] * gain * Math.min(1, j / FADE, (n - 1 - j) / FADE);
    }
    onProgress(end - start);
  };
  const jobs: Promise<void>[] = [];
  for (let i = 1; i < cuts.length; i++) {
    // Značilke vsakega kosa vzamejo desetinko sekunde; vmes naj se stran odziva.
    await new Promise((r) => setTimeout(r, 0));
    const job = chunk(cuts[i - 1], cuts[i]);
    job.catch(() => {});
    jobs.push(job);
  }
  await Promise.all(jobs);
  return out;
}

async function rebuildChunk(x: Float32Array, models: VoiceModels): Promise<Float32Array> {
  const { data, frames } = speechFeatures(downsample(x));
  const latent = await models.read(data, frames);
  if (latent.length !== frames * LATENT_SIZE) throw new Error("Model je vrnil napačno velikost");
  const out = new Float32Array(frames * FRAME_SAMPLES);
  const pieces = Array.from({ length: Math.ceil(frames / PIECE) }, (_, i) => i * PIECE);
  await Promise.all(
    pieces.map(async (start) => {
      const from = Math.max(0, start - CONTEXT);
      const to = Math.min(frames, start + PIECE + CONTEXT);
      const audio = await models.speak(
        latent.slice(from * LATENT_SIZE, to * LATENT_SIZE),
        to - from,
      );
      // Model vrne nekaj vzorcev manj, kot je okvirjev × 960.
      if (Math.abs(audio.length - (to - from) * FRAME_SAMPLES) > FRAME_SAMPLES) {
        throw new Error("Vokoder je vrnil napačno velikost");
      }
      const skip = (start - from) * FRAME_SAMPLES;
      out.set(audio.subarray(skip, skip + PIECE * FRAME_SAMPLES), start * FRAME_SAMPLES);
    }),
  );
  return out;
}

/** Meje kosov: najtišje mesto med 7. in 12. sekundo vsakega kosa. */
export function cutPoints(x: Float32Array): number[] {
  const half = 0.1 * VOICE_RATE;
  const cuts = [0];
  let start = 0;
  while (x.length - start > MAX_CHUNK) {
    let quietest = Infinity;
    let cut = start + MAX_CHUNK;
    for (let i = start + MIN_CHUNK; i < start + MAX_CHUNK; i += FADE) {
      let energy = 0;
      for (let j = i - half; j < i + half && j < x.length; j += 4) energy += x[j] * x[j];
      if (energy < quietest) {
        quietest = energy;
        cut = i;
      }
    }
    cuts.push(cut);
    start = cut;
  }
  cuts.push(x.length);
  return cuts;
}

/** Popolna digitalna tišina popači značilke, zato jo zapolni zelo tih šum. Brez govora: `null`. */
function fillSilence(x: Float32Array): Float32Array | null {
  const level = speechRms(x);
  if (level < 1e-6 || x.length < FADE * 10) return null;
  const out = x.slice();
  let seed = 1;
  for (let i = 0; i < x.length; i += FADE) {
    const end = Math.min(x.length, i + FADE);
    let energy = 0;
    for (let j = i; j < end; j++) energy += x[j] * x[j];
    if (Math.sqrt(energy / (end - i)) > level * 1e-3) continue;
    for (let j = i; j < end; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      out[j] += (seed / 2 ** 31 - 1) * level * 0.02;
    }
  }
  return out;
}

/** RMS okvirjev z govorom (največ 20 dB pod najglasnejšim). */
function speechRms(x: Float32Array): number {
  const frame = 2400;
  const power: number[] = [];
  for (let i = 0; i < x.length; i += frame) {
    const end = Math.min(x.length, i + frame);
    let s = 0;
    for (let j = i; j < end; j++) s += x[j] * x[j];
    power.push(s / (end - i));
  }
  const max = power.reduce((m, p) => Math.max(m, p), 0);
  const speech = power.filter((p) => p > max * 0.01);
  return speech.length ? Math.sqrt(speech.reduce((a, b) => a + b, 0) / speech.length) : 0;
}

/** 48 → 16 kHz: nizkoprepustni filter do 7,5 kHz, dodan rob, ki ga pričakuje model. */
const TAPS = 121;
const lowPass = (() => {
  const mid = (TAPS - 1) / 2;
  const cutoff = (2 * 7500) / VOICE_RATE;
  const h = Float64Array.from({ length: TAPS }, (_, i) => {
    const t = i - mid;
    const sinc = t === 0 ? cutoff : Math.sin(Math.PI * cutoff * t) / (Math.PI * t);
    const p = (2 * Math.PI * i) / (TAPS - 1);
    return sinc * (0.42 - 0.5 * Math.cos(p) + 0.08 * Math.cos(2 * p));
  });
  const sum = h.reduce((a, b) => a + b, 0);
  return h.map((v) => v / sum);
})();

function downsample(x: Float32Array): Float32Array {
  const lead = 40;
  const n = Math.round(x.length / 3);
  const out = new Float32Array(n + lead + 200);
  const mid = (TAPS - 1) / 2;
  for (let i = 0; i < n; i++) {
    let s = 0;
    const first = 3 * i - mid;
    for (let k = Math.max(0, -first); k < TAPS && first + k < x.length; k++) {
      s += lowPass[k] * x[first + k];
    }
    out[lead + i] = s;
  }
  return out;
}
