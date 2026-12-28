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
