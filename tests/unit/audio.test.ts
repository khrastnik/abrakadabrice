import { describe, expect, it } from "vitest";
import { integratedLoudness, peakDb } from "@/modules/audio/loudness";
import {
  assembleEpisode,
  normalizeTo,
  GAP_S,
  RITUAL_GAP_S,
  TAIL_S,
} from "@/modules/audio/assemble";
import { encodeMp3 } from "@/modules/audio/mp3";

const SR = 48000;
const sine = (seconds: number, amp: number, freq = 1000) => {
  const out = new Float32Array(Math.round(seconds * SR));
  for (let i = 0; i < out.length; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR);
  return out;
};

describe("glasnost (ITU-R BS.1770)", () => {
  it("1 kHz sinus pri 0 dBFS je približno −3,01 LUFS", () => {
    expect(integratedLoudness(sine(5, 1), SR)).toBeCloseTo(-3.01, 0);
  });
  it("1 kHz sinus pri −20 dBFS je približno −23 LUFS", () => {
    expect(integratedLoudness(sine(5, 0.1), SR)).toBeCloseTo(-23.01, 0);
  });
  it("tišina je pod absolutnim pragom", () => {
    expect(integratedLoudness(new Float32Array(SR * 2), SR)).toBe(-Infinity);
  });
  it("vrh v dBFS", () => {
    expect(peakDb(sine(1, 0.5))).toBeCloseTo(-6.02, 1);
  });
});

describe("lepljenje in normalizacija", () => {
  it("doda premore 0,6 s, 1,2 s pred ritualom in 2 s na koncu", () => {
    const keys = ["uvod", "tezava", "poskusi", "resitev", "umiritev", "ritual"] as const;
    const parts = keys.map((key) => ({ key, samples: sine(1, 0.2) }));
    const out = assembleEpisode(parts, SR);
    const expected = 6 * 1 + 4 * GAP_S + RITUAL_GAP_S + TAIL_S;
    expect(out.length / SR).toBeCloseTo(expected, 2);
    expect(GAP_S).toBe(0.6);
    expect(RITUAL_GAP_S).toBe(1.2);
    expect(TAIL_S).toBe(2);
  });

  it("normalizira na −16 LUFS ± 0,5 in ne preseže −1 dBFS", () => {
    const quiet = normalizeTo(sine(6, 0.05, 440), SR, -16);
    expect(integratedLoudness(quiet, SR)).toBeGreaterThan(-16.5);
    expect(integratedLoudness(quiet, SR)).toBeLessThan(-15.5);
    expect(peakDb(quiet)).toBeLessThanOrEqual(-0.99);
  });
});

describe("normalizacija glasnih piskov", () => {
  it("prekinjen glasen ton (vrh 0,95) doseže −16 LUFS ± 0,5", () => {
    const x = new Float32Array(SR * 8);
    for (let i = 0; i < x.length; i++) {
      const on = i % SR < SR * 0.15;
      x[i] = on ? 0.95 * Math.sin((2 * Math.PI * 1000 * i) / SR) : 0.0005 * Math.sin(i);
    }
    const y = normalizeTo(x, SR, -16);
    expect(integratedLoudness(y, SR)).toBeGreaterThan(-16.5);
    expect(integratedLoudness(y, SR)).toBeLessThan(-15.5);
    expect(peakDb(y)).toBeLessThanOrEqual(-0.99);
  });
});

describe("MP3", () => {
  it("kodira mono 64 kbps z veljavno glavo okvirja", () => {
    const mp3 = encodeMp3(sine(2, 0.3), SR, 64);
    expect(mp3.length).toBeGreaterThan(10000);
    expect(mp3.length).toBeLessThan(20000);
    expect(mp3[0]).toBe(0xff);
    expect(mp3[1] & 0xe0).toBe(0xe0);
  });
});
