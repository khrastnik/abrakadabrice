import type { Episode } from "../episodes/types";
import type { Repo } from "../repo";
import type { World } from "../worlds/types";
import {
  advanceProgress,
  createPlayerToken,
  isDelivering,
  MAX_CHILDREN,
  validName,
  type EngineDeps,
} from "../families/engine";
import {
  defaultWorld,
  eligibleWorlds,
  ensureStockedWorld,
  nextEpisodeFor,
  publishedSeries,
} from "../families/library";
import {
  addDays,
  EARLIEST,
  LATEST_CHOICE,
  localDate,
  localTime,
  minutesOf,
  TZ,
  zonedToUtc,
} from "../families/time";
import {
  isWebParent,
  PLAYABLE_STATUSES,
  type Child,
  type Parent,
  type Story,
} from "../families/types";
import { WEB_CONSENT_VERSION, webConsentText } from "./copy";
import type { PushTarget } from "./push";
import type { WebStart, WebState, WebStory, WebWorld } from "./types";

export type WebDeps = Pick<EngineDeps, "repo" | "families" | "now">;

/** Napaka, katere besedilo sme videti starš. */
export class WebError extends Error {}

const FOREVER = "2100-01-01T00:00:00.000Z";
const MAX_DEVICES = 10;
const RECENT = 6;

const toWorld = (w: World): WebWorld => ({
  id: w.id,
  slug: w.slug,
  name: w.name,
  description: w.description,
});

const toStory = (e: Episode, w: World | null, isRepeat = false): WebStory => ({
  episodeId: e.id,
  title: isRepeat ? `${e.title} (ponovitev)` : e.title,
  teaser: e.teaser,
  worldName: w?.name ?? "",
  worldSlug: w?.slug ?? "",
});

/**
 * Svetove, nastavitve in epizode v eni zahtevi prebere samo enkrat; starš jih nikoli ne spreminja.
 * Velja za eno zahtevo, zato objava ali umik epizode velja takoj.
 */
export function readOnce(repo: Repo): Repo {
  const seen = new Map<string, Promise<unknown>>();
  const once =
    <A extends unknown[], R>(name: string, read: (...args: A) => Promise<R>) =>
    (...args: A) => {
      const key = name + JSON.stringify(args);
      if (!seen.has(key)) seen.set(key, read(...args));
      return seen.get(key) as Promise<R>;
    };
  return {
    ...repo,
    worlds: { ...repo.worlds, list: once("worlds", repo.worlds.list) },
    settings: { ...repo.settings, get: once("settings", repo.settings.get) },
    episodes: {
      ...repo.episodes,
      get: once("episode", repo.episodes.get),
      list: once("episodes", repo.episodes.list),
    },
  };
}

const isPlayed = (s: Story) => PLAYABLE_STATUSES.includes(s.status);

/** Izbira na začetku: privzeti svet, za njim drugi z zalogo. */
/** `preferSlug` = svet, ki ga je starš izbral na spletni strani; če ima pravljico, je prvi. */
export async function getStart(repo: Repo, preferSlug?: string | null): Promise<WebStart> {
  const { minWorldStock } = await repo.settings.get();
  const first = await defaultWorld(repo, minWorldStock);
  const others = (await eligibleWorlds(repo, minWorldStock)).filter((w) => w.id !== first?.id);
  const out: WebStart = [];
  for (const world of first ? [first, ...others] : others) {
    const [episode] = await publishedSeries(repo, world.id);
    if (episode?.audioPath) out.push({ world: toWorld(world), story: toStory(episode, world) });
  }
  return out.sort(
    (a, b) => Number(b.world.slug === preferSlug) - Number(a.world.slug === preferSlug),
  );
}

/** Svetovi za spletno stran: najprej tisti s pravljicami, prazni so »Kmalu«. */
export async function landingWorlds(repo: Repo): Promise<{ world: World; available: boolean }[]> {
  const [worlds, start] = await Promise.all([repo.worlds.list(), getStart(repo)]);
  const ready = new Set(start.map((s) => s.world.id));
  return worlds
    .filter((w) => w.status === "onboarding")
    .map((world) => ({ world, available: ready.has(world.id) }))
    .sort((a, b) => Number(b.available) - Number(a.available));
}

/** Aktiven starš iz spletne aplikacije; izbrisan ali tuj ID vrne null. */
export async function getWebParent(deps: WebDeps, id: string | null): Promise<Parent | null> {
  const parent = id ? await deps.families.parents.get(id) : null;
  return parent && isWebParent(parent) && isDelivering(parent) ? parent : null;
}

/** Tap na »Poslušaj prvo pravljico« je privolitev: starš, otrok brez imena, privzeta ura. */
export async function beginWeb(deps: WebDeps, worldId?: string | null): Promise<Parent> {
  const start = await getStart(deps.repo);
  const chosen = start.find((s) => s.world.id === worldId) ?? start[0];
  if (!chosen) throw new WebError("Prva pravljica še nastaja. Vrni se jutri.");
  const settings = await deps.repo.settings.get();
  const parent = await deps.families.parents.create({
    phoneE164: null,
    phoneHash: null,
    displayName: null,
    timezone: TZ,
    status: settings.betaMode ? "beta" : "trial",
    source: "web",
    trialEndsAt: settings.betaMode
      ? null
      : new Date(deps.now().getTime() + 7 * 864e5).toISOString(),
    stoppedAt: null,
  });
  await deps.families.consents.create({
    parentId: parent.id,
    phoneHash: null,
    granted: true,
    consentText: webConsentText(settings.defaultDeliveryTime),
    consentVersion: WEB_CONSENT_VERSION,
    source: "web",
    wamid: null,
  });
  await createChild(deps, parent, 1, null, chosen.world.id, settings.defaultDeliveryTime, null);
  return parent;
}

async function createChild(
  deps: WebDeps,
  parent: Parent,
  position: number,
  nickname: string | null,
  worldId: string | null,
  localTime: string,
  pausedUntil: string | null,
) {
  const child = await deps.families.children.create({
    parentId: parent.id,
    nickname,
    position,
    isActive: true,
    currentWorldId: worldId,
  });
  await deps.families.schedules.upsert({
    parentId: parent.id,
    childId: child.id,
    localTime,
    timezone: TZ,
    isActive: true,
    pausedUntil,
  });
  return child;
}

/** Nova pravljica za otroka iz drugih svetov; če jih je več, tista z zadnjo objavo. */
async function freshElsewhere(deps: WebDeps, child: Child, minStock: number) {
  const others = (await eligibleWorlds(deps.repo, minStock)).filter(
    (w) => w.id !== child.currentWorldId,
  );
  const next = await Promise.all(
    others.map((w) => nextEpisodeFor(deps.repo, deps.families, child.id, w.id)),
  );
  const fresh = next.filter((n) => n !== null).filter((n) => !n.isRepeat);
  const at = (e: Episode) => e.publishedAt ?? "";
  return fresh.sort((a, b) => at(b.episode).localeCompare(at(a.episode)))[0] ?? null;
}

/**
 * Današnja pravljica otroka: začeta ostane, sicer naslednja iz izbranega sveta. Ko tam nove ni,
 * pride nova iz drugega sveta (izbira ostane), ponovitev šele, ko je otrok slišal vse.
 */
export async function todayFor(deps: WebDeps, child: Child) {
  const story = await deps.families.stories.getByChildDate(child.id, localDate(deps.now()));
  if (story && isPlayed(story)) {
    const episode = await deps.repo.episodes.get(story.episodeId);
    if (episode?.audioPath) return { story, episode, isRepeat: story.isRepeat };
  }
  const next = await upNext(deps, child);
  return next ? { story: null, ...next } : null;
}

/** Naslednja pravljica po izbranem svetu in napredku, ne glede na današnjo. */
async function upNext(deps: WebDeps, child: Child) {
  const { minWorldStock } = await deps.repo.settings.get();
  const worldId = await ensureStockedWorld(deps.repo, deps.families, child, minWorldStock);
  const next = worldId ? await nextEpisodeFor(deps.repo, deps.families, child.id, worldId) : null;
  return next?.isRepeat ? ((await freshElsewhere(deps, child, minWorldStock)) ?? next) : next;
}

/** Vsi otroci imajo isto uro in premor, zato velja urnik prvega. */
export const familySchedule = async (deps: WebDeps, children: Child[]) =>
  children[0] ? deps.families.schedules.getByChild(children[0].id) : null;

export async function getWebState(deps: WebDeps, parent: Parent, key: string): Promise<WebState> {
  const { repo, families } = deps;
  const now = deps.now();
  const today = localDate(now);
  const [children, settings, worlds, played] = await Promise.all([
    families.children.list(parent.id),
    repo.settings.get(),
    repo.worlds.list(),
    families.stories.list({ parentId: parent.id }),
  ]);
  const world = (id: string | null) => worlds.find((w) => w.id === id) ?? null;
  const stories = played.filter(isPlayed);
  const forChild = async (child: Child): Promise<WebState["children"][number]> => {
    const before = stories
      .filter((x) => x.childId === child.id && x.deliveryDate !== today)
      .sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate))
      .slice(0, RECENT);
    const [t, episodes] = await Promise.all([
      todayFor(deps, child),
      Promise.all(before.map((s) => repo.episodes.get(s.episodeId))),
    ]);
    const next = t?.story ? await upNext(deps, child) : null;
    const recent = before.flatMap((s, i) => {
      const e = episodes[i];
      return e?.audioPath ? [{ ...toStory(e, world(e.worldId)), date: s.deliveryDate }] : [];
    });
    return {
      id: child.id,
      name: child.nickname,
      worldId: child.currentWorldId,
      worldName: world(child.currentWorldId)?.name ?? "",
      today: t && {
        ...toStory(t.episode, world(t.episode.worldId), t.isRepeat),
        status: !t.story ? "waiting" : t.story.status === "listened" ? "done" : "started",
      },
      next: next && {
        ...toStory(next.episode, world(next.episode.worldId)),
        isRepeat: next.isRepeat,
      },
      recent,
    };
  };
  const [sched, notice, eligible, ...out] = await Promise.all([
    familySchedule(deps, children),
    families.notices.get(parent.id, today),
    eligibleWorlds(repo, settings.minWorldStock),
    ...children.map(forChild),
  ]);
  const time = sched?.localTime ?? settings.defaultDeliveryTime;
  const paused = sched?.pausedUntil && sched.pausedUntil > now.toISOString();
  const waiting = out.some((c) => c.today?.status === "waiting");
  const later = minutesOf(localTime(now)) >= minutesOf(time) || !waiting || Boolean(notice);
  return {
    key,
    children: out,
    worlds: eligible.map(toWorld),
    time,
    pausedUntil: !paused
      ? null
      : sched.pausedUntil! >= FOREVER.slice(0, 10)
        ? "forever"
        : localDate(new Date(sched.pausedUntil!)),
    nextNotice: later ? "jutri" : "nocoj",
    heard: stories.length,
    today,
  };
}

async function ownChild(deps: WebDeps, parent: Parent, childId: string): Promise<Child> {
  const child = (await deps.families.children.list(parent.id)).find((c) => c.id === childId);
  if (!child) throw new WebError("Otroka ne najdem. Osveži stran.");
  return child;
}

/** Že poslušana pravljica z isto epizodo (najnovejša) ali null. */
async function playedStory(deps: WebDeps, child: Child, episodeId: string) {
  return (
    (await deps.families.stories.list({ childId: child.id }))
      .filter((s) => isPlayed(s) && s.episodeId === episodeId)
      .sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate))[0] ?? null
  );
}

/**
 * Starš je začel predvajati. Šele zdaj velja pravljica za današnjo (ena na dan) in napredek se
 * premakne, zato zamujen večer ničesar ne preskoči. Vrne žeton za dogodke in oceno.
 */
export async function playWeb(
  deps: WebDeps,
  parent: Parent,
  input: { childId: string; episodeId: string },
): Promise<string> {
  const child = await ownChild(deps, parent, input.childId);
  const today = await todayFor(deps, child);
  if (today && !today.story && today.episode.id === input.episodeId) {
    const { episode, isRepeat } = today;
    const date = localDate(deps.now());
    try {
      const story = await deps.families.stories.create({
        parentId: parent.id,
        childId: child.id,
        episodeId: episode.id,
        deliveryDate: date,
        scheduledFor: deps.now().toISOString(),
        kind: episode.kind === "pilot" ? "pilot" : "regular",
        isRepeat,
        status: "sent",
      });
      await advanceProgress(deps.families, story, episode);
      return createPlayerToken(deps, story, episode);
    } catch (e) {
      // Druga naprava je začela isti hip: velja njena vrstica.
      if (!/duplicate key/.test((e as Error).message)) throw e;
    }
  }
  const story = await playedStory(deps, child, input.episodeId);
  const episode = story && (await deps.repo.episodes.get(story.episodeId));
  if (!episode) throw new WebError("Ta pravljica ni več na voljo. Osveži stran.");
  return createPlayerToken(deps, story, episode);
}

/**
 * Sme ta obiskovalec slišati epizodo? Prve epizode z začetnega zaslona so javne (predvajanje se
 * začne v istem tapu kot privolitev), druge samo otroku, ki je na vrsti ali jo je že dobil.
 */
export async function webEpisode(
  deps: WebDeps,
  parent: Parent | null,
  input: { childId: string | null; episodeId: string },
): Promise<Episode | null> {
  if ((await getStart(deps.repo)).some((s) => s.story.episodeId === input.episodeId))
    return deps.repo.episodes.get(input.episodeId);
  const child =
    parent && (await deps.families.children.list(parent.id)).find((c) => c.id === input.childId);
  if (!child) return null;
  const allowed =
    (await todayFor(deps, child))?.episode.id === input.episodeId ||
    (await playedStory(deps, child, input.episodeId));
  const episode = allowed ? await deps.repo.episodes.get(input.episodeId) : null;
  return episode?.audioPath ? episode : null;
}

/** Drug svet: velja takoj, če današnja še ni začeta, sicer od jutri. Napredek v starem ostane. */
export async function setWorld(deps: WebDeps, parent: Parent, childId: string, worldId: string) {
  const child = await ownChild(deps, parent, childId);
  const { minWorldStock } = await deps.repo.settings.get();
  if (!(await eligibleWorlds(deps.repo, minWorldStock)).some((w) => w.id === worldId))
    throw new WebError("Ta svet še nastaja.");
  await deps.families.children.update(child.id, { currentWorldId: worldId });
}

function cleanName(name: string): string | null {
  const v = name.trim();
  if (v && !validName(v)) throw new WebError("To ime ne bo delovalo. Uporabi do 20 črk.");
  return v || null;
}

export async function setName(deps: WebDeps, parent: Parent, childId: string, name: string) {
  const child = await ownChild(deps, parent, childId);
  await deps.families.children.update(child.id, { nickname: cleanName(name) });
}

export async function addWebChild(deps: WebDeps, parent: Parent, name: string) {
  const nickname = cleanName(name);
  const children = await deps.families.children.list(parent.id);
  if (children.length >= MAX_CHILDREN) throw new WebError("Dodaš lahko največ tri otroke.");
  const settings = await deps.repo.settings.get();
  const sched = await familySchedule(deps, children);
  return createChild(
    deps,
    parent,
    Math.max(0, ...children.map((c) => c.position)) + 1,
    nickname,
    (await defaultWorld(deps.repo, settings.minWorldStock))?.id ?? null,
    sched?.localTime ?? settings.defaultDeliveryTime,
    sched?.pausedUntil ?? null,
  );
}

async function patchSchedules(
  deps: WebDeps,
  parent: Parent,
  patch: { localTime?: string; pausedUntil?: string | null },
) {
  for (const c of await deps.families.children.list(parent.id)) {
    const s = await deps.families.schedules.getByChild(c.id);
    if (s) await deps.families.schedules.upsert({ ...s, ...patch });
  }
}

/** Ura, ki je danes že mimo, velja od jutri: starš naj ne dobi obvestila, ko je v aplikaciji. */
async function skipIfPast(deps: WebDeps, parent: Parent, time: string) {
  if (minutesOf(localTime(deps.now())) >= minutesOf(time))
    await deps.families.notices.claim(parent.id, localDate(deps.now()), "skipped");
}

export async function setTime(deps: WebDeps, parent: Parent, time: string) {
  if (minutesOf(time) < minutesOf(EARLIEST) || minutesOf(time) > minutesOf(LATEST_CHOICE))
    throw new WebError(`Izberi uro med ${EARLIEST} in ${LATEST_CHOICE}.`);
  await patchSchedules(deps, parent, { localTime: time });
  await skipIfPast(deps, parent, time);
}

/** Premor utiša samo obvestila. days = null: do preklica; 0: konec premora. */
export async function setPause(deps: WebDeps, parent: Parent, days: number | null) {
  const pausedUntil =
    days === null
      ? FOREVER
      : days === 0
        ? null
        : zonedToUtc(addDays(localDate(deps.now()), days), "00:00");
  await patchSchedules(deps, parent, { pausedUntil });
}

/** Shrani napravo; created pove, da je strežnik pri tem staršu še ni poznal. */
export async function subscribeWeb(deps: WebDeps, parent: Parent, target: PushTarget) {
  const mine = (await deps.families.push.list()).filter((s) => s.parentId === parent.id);
  const { created, row } = await deps.families.push.save({ parentId: parent.id, ...target });
  if (created) {
    if (mine.length >= MAX_DEVICES) await deps.families.push.remove(mine[0].endpoint);
    const sched = await familySchedule(deps, await deps.families.children.list(parent.id));
    if (sched) await skipIfPast(deps, parent, sched.localTime);
  }
  return { created, row };
}

/** Odjavi napravo; tuje naprave ni mogoče odjaviti. */
export async function unsubscribeWeb(deps: WebDeps, parent: Parent, endpoint: string) {
  const own = (await deps.families.push.list()).some(
    (s) => s.parentId === parent.id && s.endpoint === endpoint,
  );
  if (own) await deps.families.push.remove(endpoint);
}

export async function saveWebFeedback(deps: WebDeps, parent: Parent, text: string) {
  await deps.families.feedback.create({
    parentId: parent.id,
    childId: null,
    storyId: null,
    episodeId: null,
    source: "web",
    rating: null,
    reasons: [],
    text,
  });
}

export async function deleteWebParent(deps: WebDeps, parent: Parent) {
  await deps.families.consents.revokeAll(parent.id);
  await deps.families.parents.remove(parent.id);
}
