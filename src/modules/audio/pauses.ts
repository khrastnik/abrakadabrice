export type Pause = { start: number; end: number };

const FRAME_S = 0.02;
/** Najkrajši premor, kjer je rez neslišen (pika ali vejica). */
const MIN_PAUSE_S = 0.25;

/**
 * Premori med govorom v sekundah. Prag je glede na posnetek: med šumom ozadja (10. percentil) in
 * govorom (95. percentil), zato deluje pri različnih mikrofonih.
 */
export function findPauses(samples: Float32Array, sampleRate: number): Pause[] {
  const frame = Math.max(1, Math.round(FRAME_S * sampleRate));
  const db: number[] = [];
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let s = 0;
    for (let j = i; j < i + frame; j++) s += samples[j] * samples[j];
    db.push(10 * Math.log10(s / frame + 1e-12));
  }
  if (!db.length) return [];
  const sorted = [...db].sort((a, b) => a - b);
  const noise = sorted[Math.floor(0.1 * (sorted.length - 1))];
  const speech = sorted[Math.floor(0.95 * (sorted.length - 1))];
  if (speech - noise < 6) return [];
  const threshold = noise + 0.35 * (speech - noise);
  const out: Pause[] = [];
  let from = -1;
  for (let i = 0; i <= db.length; i++) {
    const quiet = i < db.length && db[i] < threshold;
    if (quiet && from < 0) from = i;
    if (!quiet && from >= 0) {
      const p = { start: (from * frame) / sampleRate, end: (i * frame) / sampleRate };
      if (p.end - p.start >= MIN_PAUSE_S - 1e-9) out.push(p);
      from = -1;
    }
  }
  return out;
}

/**
 * Možna mesta reza (s), naraščajoče; prvo je vedno začetek odseka. Tišina na koncu ne šteje: takrat
 * je pripovedovalec že opazil napako. Rez pusti največ 0,3 s premora, nadaljevanje prinese svojega.
 */
export function cutPoints(samples: Float32Array, sampleRate: number): number[] {
  const total = samples.length / sampleRate;
  const cuts = findPauses(samples, sampleRate)
    .filter((p) => p.start > 0.5 && p.end < total - 2 * FRAME_S)
    .map((p) => Math.min(p.start + 0.3, (p.start + p.end) / 2));
  return [0, ...cuts];
}

/** Indeksi besed, s katerimi se začne poved; spremni stavek po premem govoru (»…?« je rekla) ni nova poved. */
export function sentenceStarts(words: string[]): number[] {
  const out = words.length ? [0] : [];
  for (let i = 1; i < words.length; i++) {
    if (/[.!?…]["»«“”')]*$/.test(words[i - 1]) && /^["»„“'(]*\p{Lu}/u.test(words[i])) out.push(i);
  }
  return out;
}

/** Vrednost v naraščajočem seznamu, ki je najbližja cilju. */
export function nearest(list: number[], target: number): number {
  return list.reduce((best, v) => (Math.abs(v - target) < Math.abs(best - target) ? v : best));
}
