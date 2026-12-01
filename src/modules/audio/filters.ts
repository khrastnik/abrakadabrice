/**
 * Visokoprepustni filter (Butterworth, 4. red = dva kaskadna biquada, 24 dB/oktavo).
 * 80 Hz odstrani ropot (ventilator, miza, promet), glas je nad 80 Hz.
 */
export function highPass(samples: Float32Array, sampleRate: number, cutoffHz = 80): Float32Array {
  // Q za 4. red Butterworth: 0,5412 in 1,3066
  let out = samples;
  for (const q of [0.5411961, 1.306563]) out = biquadHighPass(out, sampleRate, cutoffHz, q);
  return out;
}

function biquadHighPass(x: Float32Array, sr: number, f0: number, q: number): Float32Array {
  const w0 = (2 * Math.PI * f0) / sr;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = (1 + cos) / 2 / a0;
  const b1 = -(1 + cos) / a0;
  const b2 = (1 + cos) / 2 / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  const y = new Float32Array(x.length);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    y[i] = yi;
    x2 = x1;
    x1 = xi;
    y2 = y1;
    y1 = yi;
  }
  return y;
}
