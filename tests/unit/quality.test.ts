import { describe, expect, it } from "vitest";
import { highPass } from "@/modules/audio/filters";
import { analyzeTake, rateTake } from "@/modules/audio/quality";
import { rmsDb } from "@/modules/audio/loudness";

const SR = 48000;
const sine = (seconds: number, amp: number, freq: number) => {
  const out = new Float32Array(Math.round(seconds * SR));
  for (let i = 0; i < out.length; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR);
  return out;
};
const noise = (seconds: number, amp: number) => {
  let seed = 1;
  const out = new Float32Array(Math.round(seconds * SR));
  for (let i = 0; i < out.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    out[i] = amp * ((seed / 0x7fffffff) * 2 - 1);
  }
  return out;
};
/** „Govor“: 1 s tona, 0,5 s premora, ponovljeno; v premorih šum. */
function speechLike(toneAmp: number, noiseAmp: number) {
  const parts: Float32Array[] = [];
  for (let k = 0; k < 6; k++) {
    const t = sine(1, toneAmp, 300);
    const n = noise(1, noiseAmp);
    for (let i = 0; i < t.length; i++) t[i] += n[i];
    parts.push(t, noise(0.5, noiseAmp));
  }
  const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

describe("visokoprepustni filter 80 Hz", () => {
  it("zaduši 30 Hz za več kot 15 dB in pusti 1 kHz", () => {
    const low = sine(2, 0.5, 30);
    const mid = sine(2, 0.5, 1000);
    const tail = (x: Float32Array) => x.subarray(SR); // brez prehodnega pojava
    expect(rmsDb(tail(highPass(low, SR, 80))) - rmsDb(tail(low))).toBeLessThan(-15);
    expect(Math.abs(rmsDb(tail(highPass(mid, SR, 80))) - rmsDb(tail(mid)))).toBeLessThan(0.3);
  });
});

describe("kakovost posnetka", () => {
  it("izmeri šum v premorih, raven govora in razmerje signal/šum", () => {
    const q = analyzeTake(speechLike(0.2, 0.002), SR);
    expect(q.noiseDb).toBeGreaterThan(-60);
    expect(q.noiseDb).toBeLessThan(-52);
    expect(q.snrDb).toBeGreaterThan(35);
    expect(q.peakDb).toBeLessThan(-12);
  });

  it("oceni čist, šumen, pretih, prerezan in tih posnetek", () => {
    expect(rateTake({ peakDb: -8, noiseDb: -66, speechDb: -22, snrDb: 44 }).level).toBe("good");
    expect(rateTake({ peakDb: -4, noiseDb: -54, speechDb: -23, snrDb: 31 }).level).toBe("poor");
    expect(
      rateTake({ peakDb: -4, noiseDb: -54, speechDb: -23, snrDb: 31 }).notes.join(" "),
    ).toMatch(/šum/i);
    expect(
      rateTake({ peakDb: -0.1, noiseDb: -65, speechDb: -15, snrDb: 50 }).notes.join(" "),
    ).toMatch(/prerezan/i);
    expect(
      rateTake({ peakDb: -30, noiseDb: -70, speechDb: -38, snrDb: 32 }).notes.join(" "),
    ).toMatch(/pretih/i);
    expect(rateTake({ peakDb: -8, noiseDb: -58, speechDb: -22, snrDb: 36 }).level).toBe("ok");
    expect(rateTake({ peakDb: -120, noiseDb: -200, speechDb: -200, snrDb: 0 }).notes).toEqual([
      "Posnetek je tišina: mikrofon je bil utišan ali izklopljen.",
    ]);
  });
});
