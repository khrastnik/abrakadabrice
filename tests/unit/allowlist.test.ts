import { describe, expect, it } from "vitest";
import { isAllowedForSim, parseAllowlist } from "@/modules/families/allowlist";

describe("seznam testnih številk za simulacijo", () => {
  it("razčleni vrstice, vejice in presledke; normalizira; javi neveljavne", () => {
    const r = parseAllowlist("040 000 001\n+386 40 000 002, 031123456\n\nabc");
    expect(r.phones).toEqual(["+38640000001", "+38640000002", "+38631123456"]);
    expect(r.invalid).toEqual(["abc"]);
  });
  it("brez podvojitev", () => {
    expect(parseAllowlist("040000001\n+38640000001").phones).toEqual(["+38640000001"]);
  });
  it("prazen seznam = odprto; sicer samo navedene", () => {
    expect(isAllowedForSim("+38640000009", [])).toBe(true);
    expect(isAllowedForSim("+38640000001", ["+38640000001"])).toBe(true);
    expect(isAllowedForSim("+38640000009", ["+38640000001"])).toBe(false);
  });
});
