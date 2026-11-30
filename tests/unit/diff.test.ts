import { describe, expect, it } from "vitest";
import { wordDiff } from "@/modules/episodes/diff";

describe("razlika po besedah", () => {
  it("označi samo spremenjene besede", () => {
    const d = wordDiff("Lisička je šla v gozd.", "Lisička je tiho šla v temen gozd.");
    expect(d.filter((p) => p.type === "add").map((p) => p.text.trim())).toEqual(["tiho", "temen"]);
    expect(d.filter((p) => p.type === "del")).toEqual([]);
    expect(d.map((p) => (p.type === "del" ? "" : p.text)).join("")).toBe(
      "Lisička je tiho šla v temen gozd.",
    );
  });
  it("brez sprememb vrne en sam del", () => {
    expect(wordDiff("a b", "a b")).toEqual([{ type: "same", text: "a b" }]);
  });
});
