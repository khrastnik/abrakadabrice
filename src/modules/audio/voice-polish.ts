import { Fft } from "./fft";

/**
 * Dolgoročni povprečni spekter govora po tercah (Byrne idr. 1994, moški in ženski glas skupaj),
 * dB. Vgrajeni mikrofon od njega odstopa: manj nizkih, »škatlast« pas 300–800 Hz.
 */
const SPEECH_BANDS: [hz: number, db: number][] = [
  [125, 57.7],
  [160, 56.8],
  [200, 60.2],
  [250, 60.3],
  [315, 59.0],
  [400, 62.1],
  [500, 62.1],
  [630, 60.5],
  [800, 56.8],
  [1000, 53.7],
  [1250, 53.0],
  [1600, 52.0],
  [2000, 48.7],
  [2500, 48.1],
  [3150, 46.8],
  [4000, 45.6],
  [5000, 44.5],
  [6300, 44.3],
  [8000, 43.7],
];

/** Kolikšen del odstopanja popravimo in največ koliko dB, da glas ostane pripovedovalčev. */
const EQ_AMOUNT = 0.5;
const EQ_MAX_DB = 5;

const FFT_SIZE = 4096;
/** Dolžina filtra v vzorcih (liha, linearna faza). */
const TAPS = 1025;

/** Popravek barve (dB) po tercah: polovica razlike do povprečnega govora, zglajena in omejena. */
export function toneCorrection(samples: Float32Array, sampleRate: number): number[] {
  const bands = bandLevels(samples, sampleRate);
  if (!bands) return SPEECH_BANDS.map(() => 0);
  const diff = SPEECH_BANDS.map(([, db], i) => db - bands[i]);
  const mean = diff.reduce((a, b) => a + b, 0) / diff.length;
  return diff.map((_, i) => {
    const near = diff.slice(Math.max(0, i - 1), i + 2);
    const smooth = near.reduce((a, b) => a + b, 0) / near.length - mean;
    return Math.max(-EQ_MAX_DB, Math.min(EQ_MAX_DB, EQ_AMOUNT * smooth));
  });
}

/** Uravna barvo glasu z linearno-faznim filtrom. */
export function balanceTone(samples: Float32Array, sampleRate: number): Float32Array {
  const gains = toneCorrection(samples, sampleRate);
  if (gains.every((g) => Math.abs(g) < 0.1)) return samples.slice();
  return convolve(samples, designFilter(gains, sampleRate));
}

/** Povprečna raven po tercah iz okvirjev z govorom (brez premorov). */
function bandLevels(samples: Float32Array, sampleRate: number): number[] | null {
  const fft = new Fft(FFT_SIZE);
  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  const spectra: { energy: number; bands: Float64Array }[] = [];
  const edge = Math.pow(2, 1 / 6);
  for (let start = 0; start + FFT_SIZE <= samples.length; start += FFT_SIZE / 2) {
    for (let i = 0; i < FFT_SIZE; i++) {
      re[i] = samples[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT_SIZE));
    }
    im.fill(0);
    fft.run(re, im);
    const bands = new Float64Array(SPEECH_BANDS.length);
    let energy = 0;
    SPEECH_BANDS.forEach(([hz], b) => {
      const from = Math.ceil((hz / edge / sampleRate) * FFT_SIZE);
      const to = Math.max(from, Math.floor(((hz * edge) / sampleRate) * FFT_SIZE));
      for (let k = from; k <= to; k++) bands[b] += re[k] * re[k] + im[k] * im[k];
      energy += bands[b];
    });
    spectra.push({ energy, bands });
  }
  const loudest = spectra.reduce((m, s) => Math.max(m, s.energy), 0);
  const speech = spectra.filter((s) => s.energy > loudest * 1e-3);
  if (loudest <= 0 || speech.length < 10) return null;
  return SPEECH_BANDS.map((_, b) => {
    const sum = speech.reduce((a, s) => a + s.bands[b], 0);
    return 10 * Math.log10(sum / speech.length + 1e-20);
  });
}

function designFilter(gainsDb: number[], sampleRate: number): Float64Array {
  const fft = new Fft(FFT_SIZE);
  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  for (let k = 0; k <= FFT_SIZE / 2; k++) {
    const g = Math.pow(10, gainAt((k * sampleRate) / FFT_SIZE, gainsDb) / 20);
    re[k] = g;
    if (k > 0 && k < FFT_SIZE / 2) re[FFT_SIZE - k] = g;
  }
  fft.run(re, im, true);
  const half = (TAPS - 1) / 2;
  const h = new Float64Array(TAPS);
  for (let i = 0; i < TAPS; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (TAPS + 1));
    h[i] = (re[(i - half + FFT_SIZE) % FFT_SIZE] / FFT_SIZE) * w;
  }
  return h;
}

/** Interpolacija po oktavah; pod prvo in nad zadnjo terco velja robna vrednost. */
function gainAt(hz: number, gainsDb: number[]): number {
  if (hz <= SPEECH_BANDS[0][0]) return gainsDb[0];
  for (let i = 1; i < SPEECH_BANDS.length; i++) {
    const [f1] = SPEECH_BANDS[i];
    if (hz <= f1) {
      const [f0] = SPEECH_BANDS[i - 1];
      const p = Math.log(hz / f0) / Math.log(f1 / f0);
      return gainsDb[i - 1] + p * (gainsDb[i] - gainsDb[i - 1]);
    }
  }
  return gainsDb[gainsDb.length - 1];
}

/** Konvolucija overlap-add, poravnana na sredino filtra (brez zamika). */
function convolve(x: Float32Array, h: Float64Array): Float32Array {
  const fft = new Fft(FFT_SIZE);
  const hr = new Float64Array(FFT_SIZE);
  const hi = new Float64Array(FFT_SIZE);
  hr.set(h);
  fft.run(hr, hi);
  const block = FFT_SIZE - h.length + 1;
  const shift = (h.length - 1) / 2;
  const out = new Float32Array(x.length);
  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  for (let start = 0; start < x.length; start += block) {
    re.fill(0);
    im.fill(0);
    re.set(x.subarray(start, Math.min(x.length, start + block)));
    fft.run(re, im);
    for (let k = 0; k < FFT_SIZE; k++) {
      const r = re[k] * hr[k] - im[k] * hi[k];
      im[k] = re[k] * hi[k] + im[k] * hr[k];
      re[k] = r;
    }
    fft.run(re, im, true);
    for (let i = 0; i < FFT_SIZE; i++) {
      const o = start + i - shift;
      if (o >= 0 && o < out.length) out[o] += re[i] / FFT_SIZE;
    }
  }
  return out;
}

/** Nežen kompresor: 2 : 1 nad povprečno ravnjo govora, da so tihi in glasni stavki bližje. */
export function evenOut(samples: Float32Array, sampleRate: number): Float32Array {
  const attack = Math.exp(-1 / (0.01 * sampleRate));
  const release = Math.exp(-1 / (0.2 * sampleRate));
  const threshold = speechLevelDb(samples, sampleRate);
  const out = new Float32Array(samples.length);
  if (!Number.isFinite(threshold)) return out;
  let env = 0;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i] * samples[i];
    const c = p > env ? attack : release;
    env = c * env + (1 - c) * p;
    const over = 10 * Math.log10(env + 1e-20) - threshold;
    const reduce = over > 0 ? Math.min(6, over / 2) : 0;
    out[i] = samples[i] * Math.pow(10, -reduce / 20);
  }
  return out;
}

/** Povprečna raven govora: RMS okvirjev, ki so največ 20 dB pod najglasnejšim. */
function speechLevelDb(samples: Float32Array, sampleRate: number): number {
  const frame = Math.round(0.05 * sampleRate);
  const power: number[] = [];
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let s = 0;
    for (let j = i; j < i + frame; j++) s += samples[j] * samples[j];
    power.push(s / frame);
  }
  const max = power.reduce((m, p) => Math.max(m, p), 0);
  const speech = power.filter((p) => p > max * 0.01);
  if (!speech.length || max <= 0) return -Infinity;
  return 10 * Math.log10(speech.reduce((a, b) => a + b, 0) / speech.length);
}
