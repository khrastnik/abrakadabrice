/**
 * Integrirana glasnost po ITU-R BS.1770-4 / EBU R128 (mono).
 * K-utež: dva biquad filtra (shelving + high-pass), koeficienti za poljubno frekvenco vzorčenja.
 */

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };

function kWeightingFilters(sampleRate: number): [Biquad, Biquad] {
  // Faza 1: high-shelf (pretvorba analognega prototipa, glej pyloudnorm / libebur128)
  const f0 = 1681.974450955533;
  const G = 3.999843853973347;
  const Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / sampleRate);
  const Vh = Math.pow(10, G / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const shelf: Biquad = {
    b0: (Vh + (Vb * K) / Q + K * K) / a0,
    b1: (2 * (K * K - Vh)) / a0,
    b2: (Vh - (Vb * K) / Q + K * K) / a0,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q + K * K) / a0,
  };
  // Faza 2: high-pass (RLB)
  const f1 = 38.13547087602444;
  const Q1 = 0.5003270373238773;
  K = Math.tan((Math.PI * f1) / sampleRate);
  a0 = 1 + K / Q1 + K * K;
  const hp: Biquad = {
    b0: 1,
    b1: -2,
    b2: 1,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q1 + K * K) / a0,
  };
  return [shelf, hp];
}

function applyBiquad(x: Float32Array, f: Biquad): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = f.b0 * xi + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    y[i] = yi;
    x2 = x1;
    x1 = xi;
    y2 = y1;
    y1 = yi;
  }
  return y;
}

export function integratedLoudness(samples: Float32Array, sampleRate: number): number {
  const [shelf, hp] = kWeightingFilters(sampleRate);
  const k = applyBiquad(applyBiquad(samples, shelf), hp);
  const block = Math.round(0.4 * sampleRate);
  const step = Math.round(0.1 * sampleRate);
  if (k.length < block) return -Infinity;
  const energies: number[] = [];
  for (let start = 0; start + block <= k.length; start += step) {
    let sum = 0;
    for (let i = start; i < start + block; i++) sum += k[i] * k[i];
    energies.push(sum / block);
  }
  const lufs = (e: number) => -0.691 + 10 * Math.log10(e);
  const abs = energies.filter((e) => e > 0 && lufs(e) > -70);
  if (!abs.length) return -Infinity;
  const meanAbs = abs.reduce((s, e) => s + e, 0) / abs.length;
  const relThreshold = lufs(meanAbs) - 10;
  const rel = abs.filter((e) => lufs(e) > relThreshold);
  const meanRel = rel.reduce((s, e) => s + e, 0) / rel.length;
  return lufs(meanRel);
}

export function peakDb(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}

export function rmsDb(samples: Float32Array): number {
  if (!samples.length) return -Infinity;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / samples.length);
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
}
