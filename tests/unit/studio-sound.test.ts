import { describe, expect, it } from "vitest";
import { dereverb } from "@/modules/audio/dereverb";
import { rmsDb } from "@/modules/audio/loudness";
import { balanceTone, evenOut, toneCorrection } from "@/modules/audio/voice-polish";

const SR = 48000;

function random(seed = 1) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 2 ** 32) * 2 - 1;
  };
}

/** Kratki zlogi šuma s premori: 0,15 s zvoka, 0,35 s tišine. */
function syllables(seconds: number, amp = 0.2): Float32Array {
  const r = random();
  const out = new Float32Array(seconds * SR);
  for (let i = 0; i < out.length; i++) if (i % (0.5 * SR) < 0.15 * SR) out[i] = amp * r();
  return out;
}

/** Odmev sobe: neposredni zvok in eksponentno pojemajoč rep, ki se začne po 40 ms. */
function room(x: Float32Array): Float32Array {
  const r = random(7);
  const echoes = Array.from({ length: 250 }, (_, k) => {
    const t = 0.04 + 0.0012 * k;
    return { at: Math.round((t + 0.0005 * r()) * SR), g: 0.18 * r() * Math.exp(-t / 0.12) };
  });
  const out = x.slice();
  for (const e of echoes) for (let i = e.at; i < x.length; i++) out[i] += e.g * x[i - e.at];
  return out;
}

const difference = (a: Float32Array, b: Float32Array) => rmsDb(a.map((v, i) => v - b[i]));

describe("odstranjevanje odmeva", () => {
  const dry = syllables(8);

  /** Raven med 0,1 in 0,2 s po koncu zlogov: v suhem posnetku je tam tišina, v sobi rep odmeva. */
  const tail = (x: Float32Array) =>
    rmsDb(x.filter((_, i) => i % (0.5 * SR) > 0.25 * SR && i % (0.5 * SR) < 0.35 * SR));

  it("utiša rep odmeva za vsaj 6 dB in ohrani govor", () => {
    const wet = room(dry);
    const out = dereverb(wet, SR, { maxHz: 24000 });
    expect(out.length).toBe(wet.length);
    expect(tail(out)).toBeLessThan(tail(wet) - 6);
    expect(Math.abs(rmsDb(out) - rmsDb(wet))).toBeLessThan(1);
  });

  it("čist posnetek pusti skoraj nespremenjen", () => {
    expect(difference(dereverb(dry, SR), dry)).toBeLessThan(rmsDb(dry) - 12);
  });

  it("prekratek posnetek in tišina se ne pokvarita", () => {
    const short = syllables(1).slice(0, 5000);
    expect(dereverb(short, SR)).toEqual(short);
    expect(dereverb(new Float32Array(SR * 3), SR).every((v) => v === 0)).toBe(true);
  });
});

describe("barva in glasnost glasu", () => {
  /** Šum s poudarkom okrog 500 Hz (škatlast zvok). */
  const boxy = (() => {
    const r = random(3);
    const out = new Float32Array(SR * 6);
    let y1 = 0;
    let y2 = 0;
    const p = 0.98;
    const c = 2 * p * Math.cos((2 * Math.PI * 500) / SR);
    for (let i = 0; i < out.length; i++) {
      const x = r();
      const y = x + c * y1 - p * p * y2;
      y2 = y1;
      y1 = y;
      out[i] = 0.005 * y + 0.005 * x;
    }
    return out;
  })();

  it("utiša poudarjen pas, popravek je omejen na 5 dB", () => {
    const g = toneCorrection(boxy, SR);
    expect(Math.max(...g.map(Math.abs))).toBeLessThanOrEqual(5);
    expect(g[6]).toBeLessThan(-1); // 500 Hz
    expect(g[6]).toBeLessThan(g[0]);
  });

  it("filter dejansko približa spekter in ne zamakne zvoka", () => {
    const spread = (x: Float32Array) => {
      const g = toneCorrection(x, SR);
      return Math.max(...g) - Math.min(...g);
    };
    const out = balanceTone(boxy, SR);
    expect(out.length).toBe(boxy.length);
    expect(spread(out)).toBeLessThan(spread(boxy));
    const corr = (lag: number) => {
      let s = 0;
      for (let i = 1000; i < SR; i++) s += boxy[i] * out[i + lag];
      return s;
    };
    expect(corr(0)).toBeGreaterThan(corr(8));
    expect(corr(0)).toBeGreaterThan(corr(-8));
  });

  it("zmanjša razliko med tihim in glasnim stavkom", () => {
    const x = new Float32Array(SR * 8);
    for (let i = 0; i < x.length; i++)
      x[i] = (i < x.length / 2 ? 0.05 : 0.3) * Math.sin((2 * Math.PI * 300 * i) / SR);
    const out = evenOut(x, SR);
    const gap = (y: Float32Array) => rmsDb(y.subarray(SR * 5)) - rmsDb(y.subarray(SR, SR * 3));
    expect(gap(out)).toBeLessThan(gap(x) - 1);
    expect(evenOut(new Float32Array(SR), SR).every((v) => v === 0)).toBe(true);
  });
});
