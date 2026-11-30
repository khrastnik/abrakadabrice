import { integratedLoudness } from "./loudness";

/** PRD: premor 0,6 s med odseki, 1,2 s pred ritualom in 2 s tišine na koncu. */
export const GAP_S = 0.6;
export const RITUAL_GAP_S = 1.2;
export const TAIL_S = 2;
export const TARGET_LUFS = -16;
export const PEAK_CEILING = Math.pow(10, -1 / 20); // −1 dBFS

export function assembleEpisode(
  parts: { key: string; samples: Float32Array }[],
  sampleRate: number,
): Float32Array {
  const gaps = parts.map((p, i) =>
    i === parts.length - 1 ? TAIL_S : parts[i + 1].key === "ritual" ? RITUAL_GAP_S : GAP_S,
  );
  const total = parts.reduce(
    (n, p, i) => n + p.samples.length + Math.round(gaps[i] * sampleRate),
    0,
  );
  const out = new Float32Array(total);
  let offset = 0;
  parts.forEach((p, i) => {
    out.set(p.samples, offset);
    offset += p.samples.length + Math.round(gaps[i] * sampleRate);
  });
  return out;
}

/** Mehki omejevalnik nad pragom (tanh), da ojačitev ne preseže −1 dBFS. */
function softLimit(x: number): number {
  const knee = PEAK_CEILING * 0.8;
  const a = Math.abs(x);
  if (a <= knee) return x;
  const range = PEAK_CEILING - knee;
  const limited = knee + range * Math.tanh((a - knee) / range);
  return Math.sign(x) * limited;
}

/** Ojača ali utiša na ciljno integrirano glasnost; vrhove omeji na −1 dBFS. */
export function normalizeTo(
  samples: Float32Array,
  sampleRate: number,
  targetLufs = TARGET_LUFS,
): Float32Array {
  const out = new Float32Array(samples.length);
  let gainDb = targetLufs - integratedLoudness(samples, sampleRate);
  if (!Number.isFinite(gainDb)) return out.fill(0);
  // Dve iteraciji: omejevalnik malo zniža glasnost, drugič popravimo.
  for (let pass = 0; pass < 2; pass++) {
    const gain = Math.pow(10, gainDb / 20);
    for (let i = 0; i < samples.length; i++) out[i] = softLimit(samples[i] * gain);
    const diff = targetLufs - integratedLoudness(out, sampleRate);
    if (Math.abs(diff) < 0.2) break;
    gainDb += diff;
  }
  return out;
}
