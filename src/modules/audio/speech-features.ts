import { Fft } from "./fft";

/** Vhod modela Sidon: log-mel značilke w2v-BERT 2.0 (kot `SeamlessM4TFeatureExtractor`) pri 16 kHz. */
export const MEL_BINS = 80;
const RATE = 16000;
const SIZE = 512;
const WINDOW = 400;
const HOP = 160;
const PREEMPHASIS = 0.97;
const FLOOR = 1.192092955078125e-7;

const fft = new Fft(SIZE);
/** Okno Povey. */
const win = Float64Array.from({ length: WINDOW }, (_, i) =>
  Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1)), 0.85),
);

/** Trikotni filtri v melih (Kaldi, 20–8000 Hz): za vsak pas [frekvenčni koš, utež]. */
const filters: [bin: number, weight: number][][] = (() => {
  const mel = (hz: number) => 1127 * Math.log(1 + hz / 700);
  const low = mel(20);
  const step = (mel(RATE / 2) - low) / (MEL_BINS + 1);
  return Array.from({ length: MEL_BINS }, (_, m) => {
    const left = low + m * step;
    const bins: [number, number][] = [];
    for (let k = 0; k < SIZE / 2; k++) {
      const z = (mel((k * RATE) / SIZE) - left) / step;
      const weight = Math.min(z, 2 - z);
      if (weight > 0) bins.push([k, weight]);
    }
    return bins;
  });
})();

/** Značilke [okvirji × 160]: po dva zaporedna okvirja (20 ms), vsak pas normaliziran čez kos. */
export function speechFeatures(x: Float32Array): { data: Float32Array; frames: number } {
  const count = Math.max(0, 1 + Math.floor((x.length - WINDOW) / HOP));
  const frames = count >> 1;
  const mels = new Float32Array(count * MEL_BINS);
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  for (let t = 0; t < count; t++) {
    re.fill(0);
    im.fill(0);
    let mean = 0;
    for (let i = 0; i < WINDOW; i++) mean += x[t * HOP + i] / WINDOW;
    for (let i = 0; i < WINDOW; i++) re[i] = (x[t * HOP + i] - mean) * 32768;
    for (let i = WINDOW - 1; i > 0; i--) re[i] -= PREEMPHASIS * re[i - 1];
    re[0] *= 1 - PREEMPHASIS;
    for (let i = 0; i < WINDOW; i++) re[i] *= win[i];
    fft.run(re, im);
    for (let b = 0; b < MEL_BINS; b++) {
      let sum = 0;
      for (const [k, w] of filters[b]) sum += w * (re[k] * re[k] + im[k] * im[k]);
      mels[t * MEL_BINS + b] = Math.log(Math.max(sum, FLOOR));
    }
  }
  for (let b = 0; b < MEL_BINS; b++) {
    let mean = 0;
    for (let t = 0; t < count; t++) mean += mels[t * MEL_BINS + b] / count;
    let variance = 0;
    for (let t = 0; t < count; t++) variance += (mels[t * MEL_BINS + b] - mean) ** 2;
    const sd = Math.sqrt(variance / Math.max(1, count - 1) + 1e-7);
    for (let t = 0; t < count; t++) {
      mels[t * MEL_BINS + b] = (mels[t * MEL_BINS + b] - mean) / sd;
    }
  }
  return { data: mels.slice(0, frames * 2 * MEL_BINS), frames };
}
