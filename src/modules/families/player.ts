import type { Repo } from "../repo";
import type { Episode } from "../episodes/types";
import type { World } from "../worlds/types";
import type { FamilyRepo } from "./repo";
import type { Child, PlayerToken, Story } from "./types";
import { hashToken } from "./phone";

export type PlayerData = {
  token: PlayerToken;
  episode: Episode;
  world: World | null;
  story: Story | null;
  child: Child | null;
  recent: { title: string; worldName: string }[];
};

/** Tuj, potekel ali izmišljen žeton vrne null (PRD: brez podatkov o otroku). */
export async function resolvePlayerToken(
  repo: Repo,
  families: FamilyRepo,
  raw: string,
  now: Date,
): Promise<PlayerData | null> {
  if (!/^[A-Za-z0-9]{22}$/.test(raw)) return null;
  const token = await families.tokens.getByHash(hashToken(raw));
  if (!token || token.expiresAt < now.toISOString()) return null;
  const episode = await repo.episodes.get(token.episodeId);
  if (!episode || !episode.audioPath) return null;
  const [world, story, child] = await Promise.all([
    repo.worlds.get(episode.worldId),
    token.storyId ? families.stories.get(token.storyId) : Promise.resolve(null),
    token.childId ? families.children.get(token.childId) : Promise.resolve(null),
  ]);
  const recent: PlayerData["recent"] = [];
  if (child) {
    const stories = (await families.stories.list({ childId: child.id }))
      .filter((s) => s.status !== "assigned" && s.status !== "cancelled" && s.id !== story?.id)
      .sort((a, b) => b.scheduledFor.localeCompare(a.scheduledFor))
      .slice(0, 6);
    for (const s of stories) {
      const e = await repo.episodes.get(s.episodeId);
      if (e)
        recent.push({ title: e.title, worldName: (await repo.worlds.get(e.worldId))?.name ?? "" });
    }
  }
  return { token, episode, world, story, child, recent };
}
