import { Fft } from "./fft";

/** Model `audiojs/restore` dela s spektrom pri 48 kHz (okno Hann 2048, korak 512). */
export const RESTORE_RATE = 48000;
const SIZE = 2048;
const HOP = 512;
export const RESTORE_BINS = SIZE / 2 + 1;
/** Dolge posnetke obdela v kosih po 10 s, ki se prekrivajo za 1 s. */
const CHUNK = 10 * RESTORE_RATE;
const OVERLAP = RESTORE_RATE;
/** Raven, na kateri je bil model učen (−20 dBFS RMS). */
const LEVEL = 0.1;

/** Spekter [2 (re, im) × RESTORE_BINS × okvirji] → očiščen spekter enake oblike. */
export type RunModel = (spectrum: Float32Array, frames: number) => Promise<Float32Array>;

/** Iz posnetka odstrani šum in odmev prostora. Dolžina, raven in čas ostanejo enaki. */
export async function restoreVoice(samples: Float32Array, run: RunModel): Promise<Float32Array> {
  const rms = Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / Math.max(1, samples.length));
  const out = new Float32Array(samples.length);
  if (rms < 1e-6) return out;
  const gain = LEVEL / rms;
  for (let start = 0; ; start += CHUNK - OVERLAP) {
    const end = Math.min(samples.length, start + CHUNK);
    const y = await restoreChunk(
      samples.subarray(start, end).map((v) => v * gain),
      run,
    );
    const last = end === samples.length;
    for (let i = 0; i < y.length; i++) {
      let w = 1;
      if (start > 0 && i < OVERLAP) w = 0.5 - 0.5 * Math.cos((Math.PI * i) / OVERLAP);
      if (!last && i >= CHUNK - OVERLAP)
        w = 0.5 + 0.5 * Math.cos((Math.PI * (i - CHUNK + OVERLAP)) / OVERLAP);
      out[start + i] += (w * y[i]) / gain;
    }
    if (last) return out;
  }
}

const fft = new Fft(SIZE);
const hann = Float64Array.from(
  { length: SIZE },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE),
);

async function restoreChunk(x: Float32Array, run: RunModel): Promise<Float32Array> {
  const frames = Math.floor(x.length / HOP) + 1;
  const spectrum = new Float32Array(2 * RESTORE_BINS * frames);
  const imag = RESTORE_BINS * frames;
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  // Rob posnetka zrcalimo, da imata prvi in zadnji okvir polno okno.
  const at = (i: number) => x[i < 0 ? -i : i >= x.length ? 2 * x.length - 2 - i : i] ?? 0;
  for (let t = 0; t < frames; t++) {
    const start = t * HOP - SIZE / 2;
    for (let i = 0; i < SIZE; i++) re[i] = at(start + i) * hann[i];
    im.fill(0);
    fft.run(re, im);
    for (let b = 0; b < RESTORE_BINS; b++) {
      spectrum[b * frames + t] = re[b];
      spectrum[imag + b * frames + t] = im[b];
    }
  }
  const clean = await run(spectrum, frames);
  if (clean.length !== spectrum.length) throw new Error("Model je vrnil napačno velikost");

  const out = new Float64Array(x.length);
  const weight = new Float64Array(x.length);
  for (let t = 0; t < frames; t++) {
    for (let b = 0; b < RESTORE_BINS; b++) {
      re[b] = clean[b * frames + t];
      im[b] = clean[imag + b * frames + t];
      if (b > 0 && b < SIZE / 2) {
        re[SIZE - b] = re[b];
        im[SIZE - b] = -im[b];
      }
    }
    im[0] = 0;
    im[SIZE / 2] = 0;
    fft.run(re, im, true);
    const start = t * HOP - SIZE / 2;
    for (let i = Math.max(0, -start); i < SIZE && start + i < x.length; i++) {
      out[start + i] += (re[i] / SIZE) * hann[i];
      weight[start + i] += hann[i] * hann[i];
    }
  }
  return Float32Array.from(out, (v, i) => v / Math.max(weight[i], 1e-8));
}
