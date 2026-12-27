import { describe, expect, it } from "vitest";
import { cutPoints, findPauses, nearest, sentenceStarts } from "@/modules/audio/pauses";

const SR = 48000;
/** Zaporedje [sekunde, amplituda]; šum ozadja je vedno prisoten. */
function signal(parts: [number, number][]): Float32Array {
  const out: number[] = [];
  for (const [s, amp] of parts)
    for (let i = 0; i < s * SR; i++)
      out.push(amp * Math.sin((2 * Math.PI * 220 * i) / SR) + 0.0005 * Math.sin(i * 1.7));
  return new Float32Array(out);
}

describe("premori za ponovitev od stavka", () => {
  const x = signal([
    [2, 0.3],
    [0.6, 0],
    [2, 0.3],
    [0.1, 0],
    [1, 0.3],
    [0.8, 0],
  ]);

  it("najde premore med povedmi, kratkih vrzeli ne", () => {
    const p = findPauses(x, SR);
    expect(p).toHaveLength(2);
    expect(p[0].start).toBeCloseTo(2, 1);
    expect(p[0].end).toBeCloseTo(2.6, 1);
  });

  it("rez je v premoru; tišina na koncu ne šteje; začetek je vedno možen", () => {
    const c = cutPoints(x, SR);
    expect(c).toHaveLength(2);
    expect(c[0]).toBe(0);
    expect(c[1]).toBeGreaterThan(2.1);
    expect(c[1]).toBeLessThan(2.6);
  });

  it("brez premorov ostane samo začetek odseka", () => {
    expect(cutPoints(signal([[3, 0.3]]), SR)).toEqual([0]);
    expect(cutPoints(new Float32Array(), SR)).toEqual([0]);
  });

  it("začetki povedi upoštevajo navednice", () => {
    const w = "Tedaj je prišel. »Kaj pa zdaj?« je vprašala. Nihče ni vedel.".split(" ");
    expect(sentenceStarts(w).map((i) => w[i])).toEqual(["Tedaj", "»Kaj", "Nihče"]);
    expect(nearest([0, 4, 9], 6)).toBe(4);
  });
});
