import { describe, expect, it } from "vitest";
import { episodeSteps, nextStepText } from "@/modules/episodes/flow";

describe("pot pravljice", () => {
  it("trenutni korak sledi stanju; pregled in osnutek sta isti korak", () => {
    const cur = (s: Parameters<typeof episodeSteps>[0]) =>
      episodeSteps(s)!.find((x) => x.state === "current")!.label;
    expect(cur("draft")).toBe("Pregled");
    expect(cur("in_review")).toBe("Pregled");
    expect(cur("approved")).toBe("Snemanje");
    expect(cur("recorded")).toBe("Objava");
    expect(cur("published")).toBe("V knjižnici");
    expect(episodeSteps("published")!.filter((x) => x.state === "done")).toHaveLength(4);
    expect(episodeSteps("archived")).toBeNull();
  });
  it("naslednji korak omeni gumb, ki ga naredi", () => {
    expect(nextStepText("in_review", "X")).toContain("Odobri za snemanje");
    expect(nextStepText("recorded", "X")).toContain("Objavi v knjižnico");
    expect(nextStepText("published", "Zmajev dol")).toContain("»Zmajev dol«");
  });
});
