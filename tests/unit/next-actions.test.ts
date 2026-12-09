import { describe, expect, it } from "vitest";
import { nextActions, type OverviewInput } from "@/modules/overview/next-actions";
import type { WorldStock } from "@/modules/episodes/library";
import type { World } from "@/modules/worlds/types";

const world = (id: string, name: string) => ({ id, name }) as World;
const stock = (
  id: string,
  name: string,
  published: number,
  byStatus: WorldStock["byStatus"] = {},
): WorldStock => ({ world: world(id, name), published, stock: published, byStatus, specials: 0 });

const base: OverviewInput = {
  stock: [stock("a", "Zmajev dol", 9), stock("b", "Šepetajoči gozd", 8)],
  activeFamilies: 2,
  tonight: { total: 2, pending: 2, sent: 0, failed: 0, nextTime: "19:30" },
};

describe("Pregled: kaj zdaj", () => {
  it("vrstni red: neuspele dostave, objava, pregled, snemanje, prazni svetovi", () => {
    const acts = nextActions({
      ...base,
      stock: [
        stock("a", "Zmajev dol", 1, { recorded: 1, in_review: 2, approved: 1 }),
        stock("b", "Šepetajoči gozd", 0),
      ],
      tonight: { total: 3, pending: 1, sent: 1, failed: 1, nextTime: "20:00" },
    });
    expect(acts.map((a) => a.key)).toEqual([
      "failed",
      "publish",
      "review",
      "record",
      "empty:b",
      "low",
      "tonight",
    ]);
    expect(acts[0]).toMatchObject({ tone: "warn", href: "/admin/dostava" });
    expect(acts[1].text).toContain("1 posneta pravljica čaka objavo");
    expect(acts[2]).toMatchObject({ href: "/admin/pravljice?filter=osnutki" });
    expect(acts[2].text).toContain("2 osnutka čakata");
    expect(acts.find((a) => a.key === "empty:b")).toMatchObject({
      tone: "warn",
      href: "/admin/ustvari?svet=b",
    });
  });

  it("brez dela: vse pripravljeno in nocojšnja dostava", () => {
    const acts = nextActions(base);
    expect(acts.map((a) => a.key)).toEqual(["low", "tonight"]);
    expect(acts.find((a) => a.key === "tonight")!.text).toContain("ob 19:30");
  });

  it("odprta simulacija je opozorilo z gumbom do nastavitev", () => {
    const acts = nextActions({ ...base, simOpen: true });
    expect(acts.find((a) => a.key === "sim-open")).toMatchObject({
      tone: "warn",
      href: "/admin/nastavitve",
    });
  });

  it("brez družin pokaže pot do landinga", () => {
    const acts = nextActions({
      ...base,
      stock: [stock("a", "Zmajev dol", 14)],
      activeFamilies: 0,
      tonight: { total: 0, pending: 0, sent: 0, failed: 0, nextTime: null },
    });
    expect(acts.map((a) => a.key)).toEqual(["no-families", "all-good"]);
    expect(acts[0].href).toBe("/landing");
  });
});
