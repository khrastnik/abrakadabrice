import { describe, expect, it } from "vitest";
import { rmsDb } from "@/modules/audio/loudness";
import { restoreVoice, RESTORE_BINS } from "@/modules/audio/restore";
import { balanceTone, evenOut, toneCorrection } from "@/modules/audio/voice-polish";

const SR = 48000;

function random(seed = 1) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 2 ** 32) * 2 - 1;
  };
}

describe("obnova govora", () => {
  const noise = (seconds: number, amp: number) => {
    const r = random();
    return new Float32Array(seconds * SR).map(() => amp * r());
  };

  it("model brez sprememb vrne enak posnetek, tudi čez stike kosov", async () => {
    const x = noise(23.4, 0.03);
    const frames: number[] = [];
    const out = await restoreVoice(x, async (s, f) => {
      frames.push(f);
      expect(s.length).toBe(2 * RESTORE_BINS * f);
      return s;
    });
    expect(frames).toHaveLength(3);
    expect(out.length).toBe(x.length);
    expect(rmsDb(out.map((v, i) => v - x[i]))).toBeLessThan(rmsDb(x) - 80);
  });

  it("modelu poda enako raven ne glede na glasnost posnetka", async () => {
    const levels: number[] = [];
    for (const amp of [0.01, 0.5]) {
      await restoreVoice(noise(2, amp), async (s) => {
        levels.push(rmsDb(s));
        return s;
      });
    }
    expect(levels[0]).toBeCloseTo(levels[1], 1);
  });

  it("tišina ostane tišina, napačen odgovor modela je napaka", async () => {
    const silent = await restoreVoice(new Float32Array(SR), async (s) => s);
    expect(silent.every((v) => v === 0)).toBe(true);
    await expect(restoreVoice(noise(1, 0.1), async (s) => s.slice(1))).rejects.toThrow(/velikost/);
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
