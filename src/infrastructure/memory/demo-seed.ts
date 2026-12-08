import type { FileStorage, Repo } from "@/modules/repo";
import { encodeMp3 } from "@/modules/audio/mp3";

/**
 * Demo vsebina za e2e in lokalni razvoj (ABK_SEED_DEMO=1): v vsakem svetu dve objavljeni epizodi
 * s kratkim tonskim posnetkom, zaloga za izbiro sveta = 1. Na produkciji se nikoli ne izvede.
 */
/** Stanje je skupno vsem bundlom (globalThis), zato je zastavica na samem stanju. */
export function seedDemo(owner: object, repo: Repo, storage: FileStorage): Promise<void> {
  const o = owner as { __demoSeed?: Promise<void> };
  o.__demoSeed ??= doSeed(repo, storage);
  return o.__demoSeed;
}

async function doSeed(repo: Repo, storage: FileStorage) {
  const sr = 48000;
  const tone = new Float32Array(sr * 3);
  for (let i = 0; i < tone.length; i++) tone[i] = 0.2 * Math.sin((2 * Math.PI * 330 * i) / sr);
  const mp3 = encodeMp3(tone, sr, 64);
  for (const world of await repo.worlds.list()) {
    for (const n of [1, 2]) {
      const ep = await repo.episodes.create({
        worldId: world.id,
        kind: n === 1 ? "pilot" : "regular",
        title: `${world.hero.name} in čarobna noč ${n}`.slice(0, 40),
        teaser: `${world.hero.name} doživi tiho večerno dogodivščino.`,
        createdBy: "demo",
      });
      const path = `${world.id}/${ep.id}.mp3`;
      await storage.upload("episode-audio", path, mp3.slice().buffer, "audio/mpeg");
      await repo.episodes.update(ep.id, {
        status: "published",
        number: n,
        narrator: "Maja",
        durationS: 3,
        audioPath: path,
        publishedAt: new Date().toISOString(),
      });
    }
  }
  await repo.settings.update({ minWorldStock: 1 });
}
