import { highPass } from "./filters";

export type TakeMetrics = {
  /** Vrh (dBFS). */
  peakDb: number;
  /** Šum v premorih: 10. percentil RMS 50-ms okvirjev po filtru 80 Hz (dBFS). */
  noiseDb: number;
  /** Raven govora: 95. percentil RMS okvirjev (dBFS). */
  speechDb: number;
  /** Razmerje govor/šum (dB). */
  snrDb: number;
};

export type TakeRating = { level: "good" | "ok" | "poor"; notes: string[] };

/** Cilji za čisto pripovedovanje (glej DECISIONS #24). */
export const QUALITY_TARGETS = {
  noiseGood: -62,
  noiseOk: -56,
  snrGood: 40,
  snrOk: 34,
  peakMax: -1,
  speechMin: -32,
};

const round1 = (v: number) => Math.round(v * 10) / 10;

export function analyzeTake(samples: Float32Array, sampleRate: number): TakeMetrics {
  const x = highPass(samples, sampleRate, 80);
  const frame = Math.max(1, Math.round(0.05 * sampleRate));
  const frames: number[] = [];
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  for (let i = 0; i + frame <= x.length; i += frame) {
    let s = 0;
    for (let j = i; j < i + frame; j++) s += x[j] * x[j];
    frames.push(10 * Math.log10(s / frame + 1e-20));
  }
  if (!frames.length) return { peakDb: -120, noiseDb: -120, speechDb: -120, snrDb: 0 };
  frames.sort((a, b) => a - b);
  const pct = (p: number) => frames[Math.floor(p * (frames.length - 1))];
  const noiseDb = pct(0.1);
  const speechDb = pct(0.95);
  return {
    peakDb: round1(peak > 0 ? 20 * Math.log10(peak) : -120),
    noiseDb: round1(noiseDb),
    speechDb: round1(speechDb),
    snrDb: round1(speechDb - noiseDb),
  };
}

export function rateTake(m: TakeMetrics): TakeRating {
  const t = QUALITY_TARGETS;
  if (m.peakDb < -100) {
    return { level: "poor", notes: ["Posnetek je tišina: mikrofon je bil utišan ali izklopljen."] };
  }
  const notes: string[] = [];
  let score = 2;
  if (m.peakDb > t.peakMax) {
    notes.push("Signal je prerezan: zmanjšaj ojačitev ali se odmakni od mikrofona.");
    score = 0;
  }
  if (m.speechDb < t.speechMin) {
    notes.push("Govor je pretih: približaj se mikrofonu ali povečaj ojačitev.");
    score = Math.min(score, 1);
  }
  if (m.noiseDb > t.noiseOk || m.snrDb < t.snrOk) {
    notes.push(
      `Preveč šuma v ozadju (${m.noiseDb} dB, govor/šum ${m.snrDb} dB): ugasni ventilatorje, odmakni prenosnik, mikrofon bližje ustom.`,
    );
    score = 0;
  } else if (m.noiseDb > t.noiseGood || m.snrDb < t.snrGood) {
    notes.push(`Šum je sprejemljiv (${m.noiseDb} dB), a v tihi sobi se bo slišal.`);
    score = Math.min(score, 1);
  }
  return { level: score === 2 ? "good" : score === 1 ? "ok" : "poor", notes };
}
