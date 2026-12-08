import type { Repo } from "../repo";
import type { Episode } from "../episodes/types";
import type { World } from "../worlds/types";
import type { FamilyRepo } from "./repo";

/** Objavljene epizode sveta za dostavo (brez posebnih), po številki. */
export async function publishedSeries(repo: Repo, worldId: string): Promise<Episode[]> {
  const eps = await repo.episodes.list({ worldId, status: "published" });
  return eps
    .filter((e) => e.kind !== "special" && e.number != null)
    .sort((a, b) => a.number! - b.number!);
}

export type WorldWithStock = { world: World; published: number };

/** Svetovi z zalogo; „eligible“ = v onboardingu in vsaj `minStock` objavljenih (PRD: 14). */
export async function worldsWithStock(repo: Repo): Promise<WorldWithStock[]> {
  const worlds = (await repo.worlds.list()).filter((w) => w.status !== "archived");
  const out: WorldWithStock[] = [];
  for (const world of worlds)
    out.push({ world, published: (await publishedSeries(repo, world.id)).length });
  return out;
}

export async function eligibleWorlds(repo: Repo, minStock: number): Promise<World[]> {
  return (await worldsWithStock(repo))
    .filter((w) => w.world.status === "onboarding" && w.published >= minStock)
    .sort((a, b) => b.published - a.published || a.world.name.localeCompare(b.world.name, "sl"))
    .map((w) => w.world);
}

/**
 * Privzeti svet: med primernimi tisti z največ objavljenimi (poslušanosti še ne merimo);
 * če ni primernega, svet z največ objavljenimi epizodami, sicer Šepetajoči gozd (beta).
 */
export async function defaultWorld(repo: Repo, minStock: number): Promise<World | null> {
  const eligible = await eligibleWorlds(repo, minStock);
  if (eligible.length) return eligible[0];
  const all = (await worldsWithStock(repo)).sort(
    (a, b) =>
      b.published - a.published ||
      Number(b.world.slug === "sepetajoci-gozd") - Number(a.world.slug === "sepetajoci-gozd") ||
      a.world.name.localeCompare(b.world.name, "sl"),
  );
  return all[0]?.world ?? null;
}

/**
 * Naslednja epizoda za otroka v svetu (PRD: Knjižnica in dodeljevanje): prva objavljena s številko
 * ≥ napredka; ko zaloge zmanjka, ponovitev (DECISIONS #26).
 */
export async function nextEpisodeFor(
  repo: Repo,
  families: FamilyRepo,
  childId: string,
  worldId: string,
): Promise<{ episode: Episode; isRepeat: boolean } | null> {
  const series = await publishedSeries(repo, worldId);
  if (!series.length) return null;
  const progress = await families.progress.get(childId, worldId);
  const next = progress?.nextNumber ?? 1;
  const fresh = series.find((e) => e.number! >= next);
  if (fresh) return { episode: fresh, isRepeat: false };
  // Ocene epizod še ne zbiramo (predvajalnik jih šele začne beležiti): ponovitev = prva epizoda.
  return { episode: series[0], isRepeat: true };
}
