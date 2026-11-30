import type { Repo } from "../repo";
import type { World } from "../worlds/types";
import type { Episode, EpisodeStatus } from "./types";

export const STOCK_WARNING = 7;
export const STOCK_ONBOARDING = 14;

export type WorldStock = {
  world: World;
  published: number;
  /** Zaloga = objavljene epizode minus napredek najhitrejšega otroka (otrok še ni, zato = objavljene). */
  stock: number;
  byStatus: Partial<Record<EpisodeStatus, number>>;
  specials: number;
};

export function summarize(world: World, eps: Episode[]): WorldStock {
  const mine = eps.filter((e) => e.worldId === world.id);
  const byStatus: WorldStock["byStatus"] = {};
  for (const e of mine) byStatus[e.status] = (byStatus[e.status] ?? 0) + 1;
  const published = mine.filter((e) => e.status === "published" && e.kind !== "special").length;
  const specials = mine.filter((e) => e.status === "published" && e.kind === "special").length;
  return { world, published, stock: published, byStatus, specials };
}

export async function stockByWorld(repo: Repo): Promise<WorldStock[]> {
  const [worlds, eps] = await Promise.all([repo.worlds.list(), repo.episodes.list()]);
  return worlds.filter((w) => w.status !== "archived").map((w) => summarize(w, eps));
}
