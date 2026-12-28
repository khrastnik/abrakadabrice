import { describe, expect, it } from "vitest";
import { rmsDb } from "@/modules/audio/loudness";
import { cutPoints, FRAME_SAMPLES, LATENT_SIZE, rebuildVoice } from "@/modules/audio/rebuild-voice";
import { speechFeatures } from "@/modules/audio/speech-features";
import { evenOut } from "@/modules/audio/voice-polish";

const SR = 48000;

describe("značilke govora", () => {
  it("se ujemajo z referenčno izvedbo (transformers, SeamlessM4TFeatureExtractor)", () => {
    const x = Float32Array.from(
      { length: 8000 },
      (_, k) =>
        0.2 * Math.sin((2 * Math.PI * (200 + (k / 16000) * 900) * k) / 16000) +
        0.05 * Math.sin(k * k * 0.0007),
    );
    const { data, frames } = speechFeatures(x);
    expect(frames).toBe(24);
    expect(data).toHaveLength(24 * 160);
    const reference = [
      [0, 0, 1.8499],
      [0, 40, -0.0103],
      [0, 79, -1.1932],
      [5, 20, -0.6972],
      [5, 100, -0.8939],
      [12, 60, -0.7041],
      [12, 159, -0.9226],
      [23, 3, -0.845],
      [23, 83, -1.0763],
      [23, 140, 1.7729],
    ];
    for (const [t, b, value] of reference) expect(data[t * 160 + b]).toBeCloseTo(value, 2);
  });
});

describe("obnova glasu", () => {
  /** Zlogom podoben zvok s premorom vsakih 5 s. */
  const speech = (seconds: number, amp: number) =>
    Float32Array.from({ length: seconds * SR }, (_, i) => {
      const t = i / SR;
      return t % 5 > 4.6
        ? 0
        : amp * Math.sin(2 * Math.PI * 200 * t) * Math.sin(2 * Math.PI * 2 * t);
    });
  /** Model, ki vrne ton stalne glasnosti; vokoder je kot pravi za 26 vzorcev krajši. */
  const models = {
    read: async (_: Float32Array, n: number) => new Float32Array(n * LATENT_SIZE).fill(0.5),
    speak: async (_: Float32Array, n: number) =>
      new Float32Array(n * FRAME_SAMPLES - 26).map((_, i) => 0.5 * Math.sin(i / 20)),
  };

  it("reže v premorih, kosi so dolgi 7 do 12 s", () => {
    const x = speech(31, 0.2);
    const cuts = cutPoints(x);
    expect(cuts[0]).toBe(0);
    expect(cuts.at(-1)).toBe(x.length);
    for (let i = 1; i < cuts.length - 1; i++) {
      expect((cuts[i] / SR) % 5).toBeGreaterThan(4.6);
      expect(cuts[i] - cuts[i - 1]).toBeGreaterThanOrEqual(7 * SR);
      expect(cuts[i] - cuts[i - 1]).toBeLessThanOrEqual(12 * SR);
    }
  });

  it("ohrani dolžino in glasnost posnetka ter javi napredek", async () => {
    let done = 0;
    for (const amp of [0.02, 0.4]) {
      const x = speech(23, amp);
      done = 0;
      const out = await rebuildVoice(x, models, (n) => (done += n));
      expect(out).toHaveLength(x.length);
      expect(done).toBe(x.length);
      expect(Math.abs(rmsDb(out) - rmsDb(x))).toBeLessThan(2);
    }
  });

  it("vsak okvir pride v pravi vrsti skozi vokoder s sosednjim govorom", async () => {
    // Govor nosi številko okvirja, vokoder jo zapiše v vse vzorce okvirja.
    const out = await rebuildVoice(speech(6, 0.3), {
      read: async (_, n) =>
        Float32Array.from({ length: n * LATENT_SIZE }, (_, i) => 1 + Math.floor(i / LATENT_SIZE)),
      speak: async (x, n) =>
        Float32Array.from(
          { length: n * FRAME_SAMPLES },
          (_, i) => x[Math.floor(i / FRAME_SAMPLES) * LATENT_SIZE],
        ),
    });
    const at = (frame: number) => out[frame * FRAME_SAMPLES + 480];
    for (const f of [50, 99, 100, 199, 200, 280]) {
      expect(at(f) / at(149)).toBeCloseTo((f + 1) / 150, 3);
    }
  });

  it("tišina ostane tišina, napačen odgovor modela je napaka", async () => {
    const silent = await rebuildVoice(new Float32Array(SR), models);
    expect(silent.every((v) => v === 0)).toBe(true);
    const short = async () => new Float32Array(1);
    await expect(rebuildVoice(speech(2, 0.1), { ...models, read: short })).rejects.toThrow(
      /velikost/,
    );
    await expect(rebuildVoice(speech(2, 0.1), { ...models, speak: short })).rejects.toThrow(
      /velikost/,
    );
  });
});

describe("glasnost stavkov", () => {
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
