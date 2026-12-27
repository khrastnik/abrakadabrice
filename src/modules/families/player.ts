import type { Repo } from "../repo";
import type { Episode } from "../episodes/types";
import type { World } from "../worlds/types";
import type { FamilyRepo } from "./repo";
import type { Child, PlayerToken, Story } from "./types";
import { hashToken } from "./phone";
import { PLAYABLE_STATUSES } from "./types";

export type PlayerData = {
  token: PlayerToken;
  episode: Episode;
  world: World | null;
  story: Story | null;
  child: Child | null;
  recent: { storyId: string; title: string; worldName: string }[];
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Tuj, potekel ali izmišljen žeton vrne null (PRD: brez podatkov o otroku). */
export async function resolvePlayerToken(
  repo: Repo,
  families: FamilyRepo,
  raw: string,
  now: Date,
  /** Druga že poslana pravljica istega otroka (»Poslušaj spet«). */
  storyId?: string | null,
): Promise<PlayerData | null> {
  if (!/^[A-Za-z0-9]{22}$/.test(raw)) return null;
  const token = await families.tokens.getByHash(hashToken(raw));
  if (!token || token.expiresAt < now.toISOString()) return null;
  let episodeId = token.episodeId;
  let openedStoryId = token.storyId;
  if (storyId && storyId !== token.storyId) {
    // ID pride iz URL-ja: neveljaven UUID bi pri bazi sprožil napako namesto »ni najdeno«.
    if (!token.childId || !UUID.test(storyId)) return null;
    const other = await families.stories.get(storyId);
    if (other?.childId !== token.childId || !PLAYABLE_STATUSES.includes(other.status)) return null;
    episodeId = other.episodeId;
    openedStoryId = other.id;
  }
  const episode = await repo.episodes.get(episodeId);
  if (!episode || !episode.audioPath) return null;
  const [world, story, child] = await Promise.all([
    repo.worlds.get(episode.worldId),
    openedStoryId ? families.stories.get(openedStoryId) : Promise.resolve(null),
    token.childId ? families.children.get(token.childId) : Promise.resolve(null),
  ]);
  const recent: PlayerData["recent"] = [];
  if (child) {
    const stories = (await families.stories.list({ childId: child.id }))
      .filter((s) => PLAYABLE_STATUSES.includes(s.status) && s.id !== story?.id)
      .sort((a, b) => b.scheduledFor.localeCompare(a.scheduledFor))
      .slice(0, 6);
    for (const s of stories) {
      const e = await repo.episodes.get(s.episodeId);
      if (e?.audioPath)
        recent.push({
          storyId: s.id,
          title: e.title,
          worldName: (await repo.worlds.get(e.worldId))?.name ?? "",
        });
    }
  }
  return { token, episode, world, story, child, recent };
}
