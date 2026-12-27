import { Fft } from "./fft";

/**
 * Odstranjevanje odmeva prostora z metodo WPE (weighted prediction error, Nakatani 2010): iz
 * preteklih okvirjev vsake frekvence napove pozni odmev in ga odšteje. Metoda je linearna in ne
 * ustvarja novega zvoka, zato barva in izgovor ostaneta pripovedovalčeva.
 */
export type DereverbOptions = {
  size: number;
  hop: number;
  /** Prvi upoštevani pretekli okvir; bližji okvirji so še del govora. */
  delay: number;
  taps: number;
  iterations: number;
  /** Nad to frekvenco odmeva v sobi skoraj ni, zato je ne obdelujemo. */
  maxHz: number;
};

export const DEREVERB: DereverbOptions = {
  size: 2048,
  hop: 512,
  delay: 3,
  taps: 30,
  iterations: 3,
  maxHz: 8000,
};

export function dereverb(
  samples: Float32Array,
  sampleRate: number,
  options: Partial<DereverbOptions> = {},
): Float32Array {
  const { size, hop, delay, taps, iterations, maxHz } = { ...DEREVERB, ...options };
  const fft = new Fft(size);
  const window = new Float64Array(size);
  for (let i = 0; i < size; i++) window[i] = Math.sin((Math.PI * (i + 0.5)) / size);
  const pad = size;
  const frames = Math.ceil((samples.length + pad) / hop) + 1;
  // Prekratek posnetek nima dovolj okvirjev za oceno odmeva.
  if (frames < 4 * (taps + delay)) return samples.slice();
  const bins = size / 2 + 1;
  const used = Math.min(bins, Math.ceil((maxHz * size) / sampleRate));

  // Spekter po frekvencah: re[bin * frames + okvir].
  const re = new Float32Array(used * frames);
  const im = new Float32Array(used * frames);
  const fr = new Float64Array(size);
  const fi = new Float64Array(size);
  const at = (i: number) => (i >= 0 && i < samples.length ? samples[i] : 0);
  for (let t = 0; t < frames; t++) {
    const start = t * hop - pad;
    for (let i = 0; i < size; i++) fr[i] = at(start + i) * window[i];
    fi.fill(0);
    fft.run(fr, fi);
    for (let b = 0; b < used; b++) {
      re[b * frames + t] = fr[b];
      im[b * frames + t] = fi[b];
    }
  }

  // V re/im ostane samo ocena odmeva, ki jo na koncu odštejemo od izvirnika.
  for (let b = 0; b < used; b++) {
    predictLate(
      re.subarray(b * frames, (b + 1) * frames),
      im.subarray(b * frames, (b + 1) * frames),
      delay,
      taps,
      iterations,
    );
  }

  const out = samples.slice();
  // Vsota kvadratov sinusnega okna pri prekrivanju size/hop.
  const scale = 1 / (size * (size / hop / 2));
  for (let t = 0; t < frames; t++) {
    fr.fill(0);
    fi.fill(0);
    for (let b = 0; b < used; b++) {
      const r = re[b * frames + t];
      const i = im[b * frames + t];
      fr[b] = r;
      fi[b] = i;
      if (b > 0 && b < size / 2) {
        fr[size - b] = r;
        fi[size - b] = -i;
      }
    }
    fft.run(fr, fi, true);
    const start = t * hop - pad;
    for (let i = Math.max(0, -start); i < size && start + i < out.length; i++) {
      out[start + i] -= fr[i] * window[i] * scale;
    }
  }
  return out;
}

/** Zamenja spekter ene frekvence z napovedjo njenega poznega odmeva. */
function predictLate(
  xr: Float32Array,
  xi: Float32Array,
  delay: number,
  taps: number,
  iterations: number,
) {
  const n = xr.length;
  const first = delay + taps - 1;
  let mean = 0;
  for (let t = 0; t < n; t++) mean += xr[t] * xr[t] + xi[t] * xi[t];
  mean /= n;
  const floor = mean * 1e-4 + 1e-12;
  const lr = new Float64Array(n);
  const li = new Float64Array(n);
  const weight = new Float64Array(n);
  const Ar = new Float64Array(taps * taps);
  const Ai = new Float64Array(taps * taps);
  const gr = new Float64Array(taps);
  const gi = new Float64Array(taps);

  for (let pass = 0; pass < iterations; pass++) {
    // Moč govora brez trenutne ocene odmeva, zglajena čez tri okvirje.
    for (let t = 0; t < n; t++) {
      const r = xr[t] - lr[t];
      const i = xi[t] - li[t];
      weight[t] = r * r + i * i;
    }
    let before = weight[0];
    for (let t = 0; t < n; t++) {
      const here = weight[t];
      const after = t + 1 < n ? weight[t + 1] : here;
      weight[t] = 1 / Math.max(floor, (before + here + after) / 3);
      before = here;
    }

    // Normalne enačbe: A = Σ w·y*·yᵀ, g = Σ w·y*·x.
    for (let a = 0; a < taps; a++) {
      for (let b = a; b < taps; b++) {
        let sr = 0;
        let si = 0;
        for (let t = first; t < n; t++) {
          const pr = xr[t - delay - a];
          const pi = xi[t - delay - a];
          const qr = xr[t - delay - b];
          const qi = xi[t - delay - b];
          sr += weight[t] * (pr * qr + pi * qi);
          si += weight[t] * (pr * qi - pi * qr);
        }
        Ar[a * taps + b] = sr;
        Ai[a * taps + b] = si;
        Ar[b * taps + a] = sr;
        Ai[b * taps + a] = -si;
      }
      let sr = 0;
      let si = 0;
      for (let t = first; t < n; t++) {
        const pr = xr[t - delay - a];
        const pi = xi[t - delay - a];
        sr += weight[t] * (pr * xr[t] + pi * xi[t]);
        si += weight[t] * (pr * xi[t] - pi * xr[t]);
      }
      gr[a] = sr;
      gi[a] = si;
    }
    let trace = 0;
    for (let a = 0; a < taps; a++) trace += Ar[a * taps + a];
    for (let a = 0; a < taps; a++) Ar[a * taps + a] += (1e-6 * trace) / taps + 1e-12;
    solve(Ar, Ai, gr, gi, taps);

    for (let t = 0; t < n; t++) {
      let r = 0;
      let i = 0;
      for (let k = 0; k < taps && t - delay - k >= 0; k++) {
        const pr = xr[t - delay - k];
        const pi = xi[t - delay - k];
        r += gr[k] * pr - gi[k] * pi;
        i += gr[k] * pi + gi[k] * pr;
      }
      lr[t] = r;
      li[t] = i;
    }
  }
  xr.set(lr);
  xi.set(li);
}

/** Kompleksni sistem A·g = b (Gauss); A je pozitivno definitna, zato brez izbire pivota. */
function solve(Ar: Float64Array, Ai: Float64Array, br: Float64Array, bi: Float64Array, n: number) {
  for (let c = 0; c < n; c++) {
    const dr = Ar[c * n + c];
    const di = Ai[c * n + c];
    const d = dr * dr + di * di;
    for (let r = c + 1; r < n; r++) {
      const nr = Ar[r * n + c];
      const ni = Ai[r * n + c];
      const fr = (nr * dr + ni * di) / d;
      const fi = (ni * dr - nr * di) / d;
      for (let k = c; k < n; k++) {
        const kr = Ar[c * n + k];
        const ki = Ai[c * n + k];
        Ar[r * n + k] -= fr * kr - fi * ki;
        Ai[r * n + k] -= fr * ki + fi * kr;
      }
      br[r] -= fr * br[c] - fi * bi[c];
      bi[r] -= fr * bi[c] + fi * br[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let sr = br[r];
    let si = bi[r];
    for (let k = r + 1; k < n; k++) {
      sr -= Ar[r * n + k] * br[k] - Ai[r * n + k] * bi[k];
      si -= Ar[r * n + k] * bi[k] + Ai[r * n + k] * br[k];
    }
    const dr = Ar[r * n + r];
    const di = Ai[r * n + r];
    const d = dr * dr + di * di;
    br[r] = (sr * dr + si * di) / d;
    bi[r] = (si * dr - sr * di) / d;
  }
}
