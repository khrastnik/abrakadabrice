import type { Repo } from "../repo";
import type { Episode } from "../episodes/types";
import type { WhatsAppClient } from "../whatsapp/client";
import { EVENING_TEMPLATE } from "../whatsapp/template";
import { startText } from "../whatsapp/link";
import * as C from "../whatsapp/copy";
import type { FamilyRepo } from "./repo";
import type { Child, Parent, Story, WaButton, WaPayload } from "./types";
import { DELIVERING_STATUSES, PLAYABLE_STATUSES } from "./types";
import {
  defaultWorld,
  eligibleWorlds,
  ensureStockedWorld,
  nextEpisodeFor,
  worldsWithStock,
} from "./library";
import { hashPhone, hashToken, newPlayerToken, normalizePhone } from "./phone";
import {
  addDays,
  formatSlDate,
  LATEST_CHOICE,
  EARLIEST,
  LATEST_SEND,
  localDate,
  localTime,
  minutesOf,
  parseTime,
  TZ,
  zonedToUtc,
} from "./time";

export type EngineDeps = {
  repo: Repo;
  families: FamilyRepo;
  wa: WhatsAppClient;
  now: () => Date;
  siteUrl: string;
  phonePepper: string;
};

export type Inbound = ({ text: string } | { replyId: string; title: string }) & {
  /** ID sporočila pri ponudniku (wamid); isti ID dvakrat = en učinek. */
  providerMessageId?: string;
};

const TOKEN_DAYS = 30;
export const MAX_CHILDREN = 3;

/** Velike črke brez šumnikov (PRD: ukazi neobčutljivi na velike črke in šumnike). */
export function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9: ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const hasWord = (text: string, words: string[]) => {
  const t = ` ${norm(text)} `;
  return words.some((w) => t.includes(` ${w} `));
};

/** Vljudnostne in pomožne besede okoli ukaza: »pošlji zvok, prosim« je še vedno ZVOK. */
const FILLER = /\b(PROSIM|LAHKO|POSLJI|MI|ODPRI|POKAZI|ZELIM|RADA?|BI|DANES|NOCOJ|DRUGA)\b/g;
/** Besedilo je sam ukaz; beseda sredi stavka (»zvok ne dela«) je mnenje. */
const isCommand = (text: string, words: string[]) =>
  words.includes(norm(text)) ||
  words.includes(norm(text).replace(FILLER, " ").replace(/\s+/g, " ").trim());

const CMD = {
  stop: ["STOP", "ODJAVA", "ODJAVI", "NEHAJ", "NE POSILJAJ"],
  pause: ["PAVZA", "PAUSE", "PREMOR"],
  resume: ["NADALJUJ", "RESUME"],
  skip: ["PRESKOCI", "SKIP"],
  time: ["URA"],
  menu: ["MENI", "NASTAVITVE", "MENU"],
  audio: ["ZVOK"],
  listen: ["POSLUSAJ"],
  help: ["POMOC", "HELP", "POMAGAJ"],
  start: ["ZACNI", "START"],
  delete: ["IZBRISI"],
  cancel: ["PREKLICI", "PREKLIC", "NIC", "NI TREBA"],
  price: ["CENA", "STANE", "BREZPLACNO"],
  privacy: ["ZASEBNOST"],
  whatIs: ["KAJ JE TO"],
};

/** Samo pozdrav brez vsebine; »Živjo, zvok ne dela« je povratna informacija. */
const isGreeting = (text: string) =>
  /^((ZIVJO|ZDRAVO|HEJ|HOJ|POZDRAVLJENI|DOBER DAN|DOBER VECER)( ABRAKADABRICA)?|ABRAKADABRICA)$/.test(
    norm(text),
  );

const QUESTION = /\?|^\s*(kako|kaj|kdaj|kje|ali|zakaj|koliko|a)\s/i;
/** »ne nehaj«: zanikana odjava. »Ne pošiljaj« je ukaz sam po sebi. */
const NOT_STOP = /\bNE (NEHAJ|STOP|ODJAV)/;
/** Beseda za odjavo: kratek ukaz odjavi takoj, vprašanje ali daljši stavek najprej ponudi gumb. */
function stopIntent(text: string): "stop" | "ask" | null {
  if (!hasWord(text, CMD.stop) && !/\bODJAVI(M|TI|TE)\b/.test(norm(text))) return null;
  const words = norm(text).split(" ").length;
  return QUESTION.test(text) || NOT_STOP.test(norm(text)) || words > 5 ? "ask" : "stop";
}

/** Privolitev z besedo: samo »da«, »ja« ali napis z gumba, brez drugega besedila. */
const isConsentText = (text: string) => /^(DA|JA|(DA|JA) (ZACNI|PROSIM))$/.test(norm(text));
/** Prijazen odziv brez vsebine (tudi sam emoji). */
const isNod = (text: string) => /^(OK|OKEJ|OKAY|V REDU|SUPER|HVALA|DOBRO|)$/.test(norm(text));
const asksWhen = (text: string) =>
  /\b(OB KATERI URI|KATERO URO|OB KOLIKIH)\b|\bKDAJ\b.*\b(PRIDE|PRAVLJIC\w*|POSLJES|DOBIM|NASLEDNJA|NOVA)\b/.test(
    norm(text),
  );

/** Koliko časa velja vprašanje po imenu, uri ali mnenju; pozneje je sporočilo spet navadno. */
const AWAIT_MS = 30 * 60_000;

type Ctx = EngineDeps & { parent: Parent };

/* ---------------- javni vhodi ---------------- */

/** Vstop s spletne strani: ustvari starša (ali vrne obstoječega) in odda prvo sporočilo. */
export async function registerFromLanding(
  deps: EngineDeps,
  input: { phone: string; worldSlug?: string | null; source?: string | null },
): Promise<{ parent: Parent; created: boolean }> {
  const phone = normalizePhone(input.phone);
  if (!phone) throw new Error("Številka ni veljavna.");
  const existing = await deps.families.parents.getByPhone(phone);
  if (existing) return { parent: existing, created: false };
  const parent = await deps.families.parents.create({
    phoneE164: phone,
    phoneHash: hashPhone(phone, deps.phonePepper),
    displayName: null,
    timezone: TZ,
    status: "onboarding",
    source: input.source ?? "landing",
    trialEndsAt: null,
    stoppedAt: null,
  });
  const world = input.worldSlug
    ? (await deps.repo.worlds.list()).find((w) => w.slug === input.worldSlug)
    : null;
  await handleInbound(deps, parent.id, {
    text: startText(world?.name),
  });
  return { parent, created: true };
}

/** Obdelava dohodnega sporočila (webhook v fazi 9, simuliran klepet zdaj). */
export async function handleInbound(
  deps: EngineDeps,
  parentId: string,
  input: Inbound,
): Promise<void> {
  const parent = await deps.families.parents.get(parentId);
  if (!parent) throw new Error("Starš ne obstaja");
  await deps.families.messages.create({
    parentId,
    direction: "in",
    type: "text" in input ? "text" : "reply",
    templateName: null,
    providerMessageId: input.providerMessageId ?? `in.${crypto.randomUUID()}`,
    status: "received",
    body: "text" in input ? input.text : input.title,
    payload:
      "text" in input
        ? { kind: "text", body: input.text }
        : { kind: "reply", id: input.replyId, title: input.title },
  });
  const ctx: Ctx = { ...deps, parent };
  const text = "text" in input ? input.text : "";
  const reply = "replyId" in input ? input.replyId : null;

  // STOP ima vedno prednost (PRD).
  const intent = text && parent.status !== "stopped" ? stopIntent(text) : null;
  if (intent === "stop" || reply === "menu:stop") return stop(ctx);
  if (intent === "ask") {
    return say(
      ctx,
      C.STOP_ASK,
      parent.status === "onboarding"
        ? [C.BTN.consentYes, C.BTN.stopNow]
        : [C.BTN.stopNow, C.BTN.pause, C.BTN.menu],
    );
  }

  if (parent.status === "onboarding") return onboarding(ctx, text, reply);
  if (parent.status === "stopped" || parent.status === "deleted") return stopped(ctx, text, reply);
  return active(ctx, text, reply);
}

/* ---------------- onboarding ---------------- */

async function onboarding(ctx: Ctx, text: string, reply: string | null) {
  const conv = await ctx.families.conversations.get(ctx.parent.id);
  const worldFromText = await worldFromStartText(ctx, text);
  const worldId = worldFromText?.id ?? (conv?.context.worldId as string | undefined) ?? null;

  if (reply === C.BTN.consentYes.id || isConsentText(text)) {
    if (conv) return consent(ctx, worldId);
  }
  if (reply === C.BTN.howItWorks.id) {
    return send(ctx, { kind: "buttons", body: C.HOW_IT_WORKS, buttons: [C.BTN.consentYes] });
  }
  const start = [C.BTN.consentYes, C.BTN.howItWorks];
  if (conv && hasWord(text, CMD.help)) return say(ctx, C.HELP_START, [C.BTN.consentYes]);
  if (conv && text && isNod(text)) return say(ctx, C.TAP_TO_START, start);
  const restarts = isStartText(text) || isGreeting(text) || isCommand(text, CMD.start);
  if (conv && text && !restarts) {
    const answer = keywordAnswer(ctx, text);
    if (answer) {
      await send(ctx, { kind: "text", body: answer });
      return greet(ctx, worldId);
    }
    const errorCount = conv.errorCount + 1;
    await ctx.families.conversations.save({ ...conv, errorCount });
    await send(ctx, { kind: "text", body: errorCount >= 3 ? C.ASK_HELP : C.NOT_UNDERSTOOD });
    return greet(ctx, worldId);
  }
  await ctx.families.conversations.save({
    parentId: ctx.parent.id,
    state: "consent",
    childId: null,
    stepVersion: 1,
    errorCount: 0,
    context: { worldId },
  });
  return greet(ctx, worldId);
}

const isStartText = (text: string) => /^\s*za[cč]ni\s*:/i.test(text);

/** Svet iz »Začni: {svet}«; svet brez objavljenih pravljic se prezre, da ga pozdrav ne obljubi. */
async function worldFromStartText(ctx: Ctx, text: string) {
  const m = text.match(/^\s*za[cč]ni\s*:\s*(.+)$/i);
  if (!m) return null;
  const wanted = norm(m[1]);
  return (
    (await worldsWithStock(ctx.repo)).find((w) => w.published > 0 && norm(w.world.name) === wanted)
      ?.world ?? null
  );
}

const privacyUrl = (ctx: Ctx) => `${ctx.siteUrl}/zasebnost`;

async function greet(ctx: Ctx, worldId: string | null) {
  const settings = await ctx.repo.settings.get();
  const world = worldId ? await ctx.repo.worlds.get(worldId) : null;
  return send(ctx, {
    kind: "buttons",
    body: C.greeting(settings.defaultDeliveryTime, world?.name ?? null, privacyUrl(ctx)),
    footer: C.FOOTER_STOP,
    buttons: [C.BTN.consentYes, C.BTN.howItWorks],
  });
}

function keywordAnswer(ctx: Ctx, text: string): string | null {
  if (hasWord(text, CMD.price)) return C.PRICE;
  if (hasWord(text, CMD.privacy)) return C.PRIVACY(privacyUrl(ctx));
  if (hasWord(text, CMD.whatIs)) return C.WHAT_IS;
  return null;
}

/** Tap »Da, začni«: izrecna privolitev, otrok s privzetim svetom, prva pravljica takoj. */
async function consent(ctx: Ctx, worldId: string | null, opts: { restart?: boolean } = {}) {
  const settings = await ctx.repo.settings.get();
  const world =
    (worldId ? await ctx.repo.worlds.get(worldId) : null) ??
    (await defaultWorld(ctx.repo, settings.minWorldStock));
  await ctx.families.consents.create({
    parentId: ctx.parent.id,
    phoneHash: ctx.parent.phoneHash,
    granted: true,
    consentText: C.greeting(settings.defaultDeliveryTime, world?.name ?? null, privacyUrl(ctx)),
    consentVersion: C.CONSENT_VERSION,
    source: opts.restart ? "whatsapp:restart" : (ctx.parent.source ?? "whatsapp"),
    wamid: null,
  });
  const now = ctx.now();
  ctx.parent = await ctx.families.parents.update(ctx.parent.id, {
    status: settings.betaMode ? "beta" : "trial",
    trialEndsAt: settings.betaMode ? null : new Date(now.getTime() + 7 * 864e5).toISOString(),
    stoppedAt: null,
  });
  let children = await ctx.families.children.list(ctx.parent.id);
  if (!children.length) {
    children = [
      await ctx.families.children.create({
        parentId: ctx.parent.id,
        nickname: null,
        position: 1,
        isActive: true,
        currentWorldId: world?.id ?? null,
      }),
    ];
  }
  for (const child of children) {
    const sched = await ctx.families.schedules.getByChild(child.id);
    await ctx.families.schedules.upsert({
      parentId: ctx.parent.id,
      childId: child.id,
      localTime: sched?.localTime ?? settings.defaultDeliveryTime,
      timezone: TZ,
      isActive: true,
      pausedUntil: null,
    });
  }
  const child = children[0];
  await ctx.families.conversations.save({
    parentId: ctx.parent.id,
    state: "active",
    childId: child.id,
    stepVersion: 1,
    errorCount: 0,
    context: {},
  });
  if (opts.restart) await restoreTonight(ctx, children, "cancelled");
  else await sendToday(ctx, child);
  return sendStep4(ctx, child);
}

/** Je ura hhmm danes že mimo (ali je prepozno za pošiljanje)? Potem besedila rečejo »jutri«. */
function isPastToday(ctx: Ctx, hhmm: string): boolean {
  const nowMin = minutesOf(localTime(ctx.now()));
  return nowMin >= minutesOf(hhmm) || nowMin > minutesOf(LATEST_SEND);
}

/** Pride današnja pravljica še ob izbrani uri? Vrne uro ali null (premor, preskok, prepozno). */
async function eveningAhead(ctx: Ctx, child: Child): Promise<string | null> {
  const sched = await ctx.families.schedules.getByChild(child.id);
  if (!sched || !sched.isActive) return null;
  const today = localDate(ctx.now());
  const story = await ctx.families.stories.getByChildDate(child.id, today);
  if (story && story.status !== "assigned") return null;
  const at = story?.scheduledFor ?? zonedToUtc(today, sched.localTime);
  if (at <= ctx.now().toISOString() || (sched.pausedUntil && sched.pausedUntil > at)) return null;
  return localTime(new Date(at));
}

/** Konec premora ali vrnitev po STOP: nocojšnja pravljica spet pride, če njena ura še ni mimo. */
async function restoreTonight(ctx: Ctx, children: Child[], from: "skipped" | "cancelled") {
  const today = localDate(ctx.now());
  for (const child of children) {
    const story = await ctx.families.stories.getByChildDate(child.id, today);
    const sched = await ctx.families.schedules.getByChild(child.id);
    if (story?.status !== from || !sched || isPastToday(ctx, sched.localTime)) continue;
    const next =
      child.currentWorldId &&
      (await nextEpisodeFor(ctx.repo, ctx.families, child.id, child.currentWorldId));
    if (!next) continue;
    await ctx.families.stories.update(story.id, {
      status: "assigned",
      episodeId: next.episode.id,
      isRepeat: next.isRepeat,
      scheduledFor: zonedToUtc(today, sched.localTime),
    });
  }
}

/** Konec dolgega premora (null = do preklica) ali undefined, če otrok nima premora čez jutri. */
async function pauseEnd(ctx: Ctx, child: Child): Promise<string | null | undefined> {
  const until = (await ctx.families.schedules.getByChild(child.id))?.pausedUntil;
  if (!until || until <= zonedToUtc(addDays(localDate(ctx.now()), 1), "00:00")) return undefined;
  return until === PAUSE_FOREVER ? null : formatSlDate(localDate(new Date(until)));
}

const sayPaused = (ctx: Ctx, until: string | null) =>
  say(ctx, C.PAUSED(until), [C.BTN.resume, C.BTN.menu]);

/**
 * Današnja pravljica takoj (prva ob privolitvi ali na ukaz). Velja ena na dan: ista dostava
 * zasede datum, zato je večerni runner ne pošlje še enkrat (DECISIONS #38).
 */
async function sendToday(ctx: Ctx, child: Child, buttons: WaButton[] = []) {
  const settings = await ctx.repo.settings.get();
  const worldId = await ensureStockedWorld(ctx.repo, ctx.families, child, settings.minWorldStock);
  const next = worldId && (await nextEpisodeFor(ctx.repo, ctx.families, child.id, worldId));
  if (!next) {
    const time = (await ctx.families.schedules.getByChild(child.id))?.localTime ?? "19:30";
    return say(ctx, C.NO_STORY_YET(time, isPastToday(ctx, time)), buttons);
  }
  const first = !(await latestStory(ctx, child));
  const evening = await eveningAhead(ctx, child);
  const today = localDate(ctx.now());
  const existing = await ctx.families.stories.getByChildDate(child.id, today);
  // Stanje »sent« pred pošiljanjem: runner ob isti minuti ne more poslati druge.
  const story = existing
    ? await ctx.families.stories.update(existing.id, { status: "sent", nextAttemptAt: null })
    : await ctx.families.stories.create({
        parentId: ctx.parent.id,
        childId: child.id,
        episodeId: next.episode.id,
        deliveryDate: today,
        scheduledFor: ctx.now().toISOString(),
        kind: next.episode.kind === "pilot" ? "pilot" : "regular",
        isRepeat: next.isRepeat,
        status: "sent",
      });
  try {
    await deliverStory(ctx, story, first ? "pilot" : "now", evening);
  } catch (e) {
    // Neuspelo: pravljica naj pride ob običajni uri.
    const sched = await ctx.families.schedules.getByChild(child.id);
    await ctx.families.stories.update(story.id, {
      status: "assigned",
      scheduledFor: existing?.scheduledFor ?? zonedToUtc(today, sched?.localTime ?? "19:30"),
    });
    throw e;
  }
}

async function sendStep4(ctx: Ctx, child: Child) {
  const sched = await ctx.families.schedules.getByChild(child.id);
  const world = child.currentWorldId ? await ctx.repo.worlds.get(child.currentWorldId) : null;
  return send(ctx, {
    kind: "buttons",
    body: C.step4(
      (await eveningAhead(ctx, child)) ? "nocoj" : "jutri",
      sched?.localTime ?? "19:30",
      world?.name ?? "pravljic",
    ),
    buttons: [C.BTN.otherTheme, C.BTN.otherTime, C.BTN.menu],
  });
}

/* ---------------- dostava pravljice ---------------- */

/** Pošlje pravljico (pilot takoj ali večerna predloga) in premakne napredek otroka. */
export async function deliverStory(
  ctx: EngineDeps & { parent: Parent },
  story: Story,
  mode: "pilot" | "now" | "evening",
  /** Ura večernega sporočila, ki zaradi te pravljice odpade. */
  replacesEvening: string | null = null,
) {
  const episode = await ctx.repo.episodes.get(story.episodeId);
  const child = await ctx.families.children.get(story.childId);
  if (!episode || !child || !ctx.parent.phoneE164) return;
  const url = await playerUrl(ctx, story, episode);
  if (mode !== "evening") {
    const teaser = story.isRepeat ? `Ponovitev: ${episode.teaser}` : episode.teaser;
    await send(ctx, {
      kind: "cta",
      body:
        mode === "pilot"
          ? C.firstStory(episode.title, teaser)
          : C.todayStory(episode.title, teaser, replacesEvening),
      footer: mode === "now" ? C.FOOTER_NOW : undefined,
      label: "Poslušaj",
      url,
      storyId: story.id,
    });
  } else {
    const title = story.isRepeat ? `${episode.title} (ponovitev)` : episode.title;
    await send(ctx, {
      kind: "template",
      template: EVENING_TEMPLATE,
      body: C.evening(child.nickname, title),
      params: [child.nickname ?? C.NO_NAME, title],
      footer: C.FOOTER_EVENING,
      url: { label: C.EVENING_URL_LABEL, url },
      buttons: [audioButton(story), C.BTN.otherTheme],
      storyId: story.id,
    });
  }
  await ctx.families.stories.update(story.id, { status: "sent" });
  await advanceProgress(ctx.families, story, episode);
}

/** Otrok je dobil epizodo: naslednjič pride naslednja. Ponovitev napredka ne premakne. */
export async function advanceProgress(families: FamilyRepo, story: Story, episode: Episode) {
  if (story.isRepeat || episode.number == null) return;
  await families.progress.save({
    childId: story.childId,
    worldId: episode.worldId,
    nextNumber: episode.number + 1,
    lastEpisodeId: episode.id,
  });
}

async function playerUrl(ctx: EngineDeps, story: Story, episode: Episode): Promise<string> {
  return `${ctx.siteUrl}/p/${await createPlayerToken(ctx, story, episode)}`;
}

export async function createPlayerToken(
  ctx: Pick<EngineDeps, "families" | "now">,
  story: Story,
  episode: Episode,
): Promise<string> {
  const token = newPlayerToken();
  await ctx.families.tokens.create({
    tokenHash: hashToken(token),
    parentId: story.parentId,
    storyId: story.id,
    childId: story.childId,
    episodeId: episode.id,
    isTest: false,
    expiresAt: new Date(ctx.now().getTime() + TOKEN_DAYS * 864e5).toISOString(),
  });
  return token;
}

/* ---------------- odjavljen ---------------- */

async function stopped(ctx: Ctx, text: string, reply: string | null) {
  const children = await ctx.families.children.list(ctx.parent.id);
  // Izbris podatkov mora delovati tudi po odjavi (GDPR).
  if (reply === C.BTN.deleteYes.id) return deleteAll(ctx);
  if (reply === C.BTN.deleteNo.id) return send(ctx, { kind: "text", body: C.DELETE_CANCELLED });
  if (hasWord(text, CMD.delete)) {
    return send(ctx, {
      kind: "buttons",
      body: C.DELETE_ASK,
      buttons: [C.BTN.deleteYes, C.BTN.deleteNo],
    });
  }
  if (reply === C.BTN.restartYes.id || reply === C.BTN.restartFresh.id) {
    if (reply === C.BTN.restartFresh.id) {
      for (const c of children) {
        if (c.currentWorldId) {
          await ctx.families.progress.save({
            childId: c.id,
            worldId: c.currentWorldId,
            nextNumber: 1,
            lastEpisodeId: null,
          });
        }
      }
    }
    return consent(ctx, null, { restart: true });
  }
  if (hasWord(text, CMD.help)) return say(ctx, C.HELP_STOPPED, [C.BTN.startAgain]);
  if (hasWord(text, CMD.start) || reply === C.BTN.consentYes.id || reply === C.BTN.startAgain.id) {
    if (!children.length) {
      await ctx.families.parents.update(ctx.parent.id, { status: "onboarding" });
      ctx.parent.status = "onboarding";
      return onboarding(ctx, "", null);
    }
    return send(ctx, {
      kind: "buttons",
      body: C.RESTART_ASK(children[0].nickname),
      buttons: [C.BTN.restartYes, C.BTN.restartFresh],
    });
  }
  return say(ctx, C.STOPPED_INFO, [C.BTN.startAgain]);
}

async function stop(ctx: Ctx) {
  await ctx.families.parents.update(ctx.parent.id, {
    status: "stopped",
    stoppedAt: ctx.now().toISOString(),
  });
  await ctx.families.consents.revokeAll(ctx.parent.id);
  for (const s of await ctx.families.stories.list({
    parentId: ctx.parent.id,
    status: "assigned",
  })) {
    await ctx.families.stories.update(s.id, { status: "cancelled" });
  }
  return send(ctx, { kind: "text", body: C.STOPPED });
}

/* ---------------- aktiven starš ---------------- */

async function active(ctx: Ctx, text: string, reply: string | null) {
  const conv = (await ctx.families.conversations.get(ctx.parent.id)) ?? {
    parentId: ctx.parent.id,
    state: "active",
    childId: null,
    stepVersion: 1,
    errorCount: 0,
    context: {},
  };
  const children = await ctx.families.children.list(ctx.parent.id);
  const childFor = (id?: string | null) => children.find((c) => c.id === id) ?? children[0];
  const setState = (state: string, context: Record<string, unknown> = {}, childId = conv.childId) =>
    ctx.families.conversations.save({
      ...conv,
      state,
      context: { ...context, at: ctx.now().toISOString() },
      childId,
      errorCount: 0,
    });

  // Čakajoči vnosi (prosto besedilo)
  let waiting = conv.state.startsWith("await_");
  if (waiting && text) {
    const age = ctx.now().getTime() - Date.parse(String((conv.context as { at?: string }).at ?? 0));
    const cancelled = isCommand(text, CMD.cancel);
    // Ukaz, preklic ali potekel čas prekine vnos.
    if (cancelled || !(age <= AWAIT_MS) || isCommand(text, Object.values(CMD).flat())) {
      waiting = false;
      await setState("active");
      if (cancelled && age <= AWAIT_MS) return say(ctx, C.INPUT_CANCELLED);
    }
  }
  if (waiting && text) {
    if (conv.state === "await_name") {
      const name = text.trim();
      if (!validName(name)) return say(ctx, C.NAME_INVALID, [C.BTN.menu]);
      await ctx.families.children.update(childFor(conv.childId).id, { nickname: name });
      await setState("active");
      return say(ctx, C.NAME_SAVED(name));
    }
    if (conv.state === "await_time") {
      const t = parseTime(text);
      if (!t) return say(ctx, C.TIME_INVALID, [C.BTN.menu]);
      if (minutesOf(t) < minutesOf(EARLIEST) || minutesOf(t) > minutesOf(LATEST_CHOICE)) {
        return say(ctx, C.TIME_OUT_OF_RANGE(t), [C.BTN.menu]);
      }
      await setState("active");
      return changeTime(ctx, childFor(conv.childId), t);
    }
    if (conv.state === "await_feedback") {
      await ctx.families.feedback.create({
        parentId: ctx.parent.id,
        childId: null,
        storyId: null,
        episodeId: null,
        source: "whatsapp",
        rating: null,
        reasons: [],
        text: text.slice(0, 2000),
      });
      await setState("active");
      return say(ctx, C.FEEDBACK_THANKS);
    }
  }

  // Gumbi in vrstice seznamov
  if (reply) {
    const [kind, a, b] = reply.split(":");
    if (kind === "theme" && a) return changeTheme(ctx, childFor(conv.childId), a);
    if (kind === "time" && a === "other") {
      await setState("await_time");
      return say(ctx, C.TIME_OTHER_PROMPT, []);
    }
    if (kind === "time" && a) return changeTime(ctx, childFor(conv.childId), `${a}:${b}`);
    if (kind === "pause") return pause(ctx, a === "until" ? null : Number(a));
    if (kind === "delete") {
      if (a === "yes") return deleteAll(ctx);
      return say(ctx, C.DELETE_CANCELLED);
    }
    if (kind === "child" && a && b) {
      await setState(conv.state, conv.context, a);
      return menuAction(ctx, children, `menu:${b}`, a, setState);
    }
    if (kind === "story" && a === "audio") {
      const story = b ? await sentStory(ctx, b) : null;
      if (story) return sendAudio(ctx, story);
      return menuAction(ctx, children, "menu:audio", null, setState);
    }
    if (reply === C.BTN.resume.id) return resume(ctx);
    if (reply === C.BTN.menu.id) {
      // Meni prekine tudi čakajoči vnos (ime, ura, mnenje).
      await setState("active");
      return sendMenu(ctx, childFor(conv.childId));
    }
    if (kind === "menu") return menuAction(ctx, children, reply, null, setState);
    if (kind === "consent") return sendStep4(ctx, childFor(conv.childId));
  }

  const world = await worldFromStartText(ctx, text);
  if (world) {
    if (children.length === 1) return changeTheme(ctx, children[0], world.id);
    return menuAction(ctx, children, "menu:theme", null, setState);
  }
  if (isGreeting(text)) return hello(ctx, children, childFor(conv.childId));

  // Ukazi v prostem besedilu
  if (isCommand(text, CMD.menu)) return sendMenu(ctx, childFor(conv.childId));
  if (hasWord(text, CMD.pause)) return menuAction(ctx, children, "menu:pause", null, setState);
  if (isCommand(text, CMD.resume)) return resume(ctx);
  if (isCommand(text, CMD.skip)) return skipTonight(ctx, children);
  if (isCommand(text, CMD.time)) return menuAction(ctx, children, "menu:time", null, setState);
  if (isCommand(text, CMD.audio)) return menuAction(ctx, children, "menu:audio", null, setState);
  if (isCommand(text, CMD.listen)) return menuAction(ctx, children, "menu:listen", null, setState);
  if (hasWord(text, CMD.help)) return say(ctx, C.HELP);
  if (hasWord(text, CMD.delete)) return menuAction(ctx, children, "menu:delete", null, setState);
  if (isCommand(text, CMD.start)) return sendStep4(ctx, childFor(conv.childId));
  if (asksWhen(text)) return sayWhen(ctx, childFor(conv.childId));
  const answer = keywordAnswer(ctx, text);
  if (answer) return say(ctx, answer);

  // Drugo prosto besedilo: povratna informacija (PRD: brez odgovora AI)
  await ctx.families.feedback.create({
    parentId: ctx.parent.id,
    childId: null,
    storyId: null,
    episodeId: null,
    source: "whatsapp",
    rating: null,
    reasons: [],
    text: text.slice(0, 2000),
  });
  return say(ctx, C.FREE_TEXT_THANKS);
}

type SetState = (
  state: string,
  context?: Record<string, unknown>,
  childId?: string | null,
) => Promise<unknown>;

const childLabel = (c: Child, i: number) => c.nickname ?? `Otrok ${i + 1}`;

async function menuAction(
  ctx: Ctx,
  children: Child[],
  id: string,
  childId: string | null,
  setState: SetState,
) {
  const action = id.split(":")[1];
  const perChild = ["theme", "name", "time", "listen", "audio"].includes(action);
  if (perChild && children.length > 1 && !childId) {
    return send(ctx, {
      kind: "buttons",
      body: C.WHO_FOR,
      buttons: children
        .slice(0, 3)
        .map((c, i) => ({ id: `child:${c.id}:${action}`, title: childLabel(c, i).slice(0, 20) })),
    });
  }
  const child = children.find((c) => c.id === childId) ?? children[0];
  switch (action) {
    case "skip":
      return skipTonight(ctx, children);
    case "pause":
      return send(ctx, {
        kind: "buttons",
        body: C.PAUSE_ASK,
        buttons: [C.BTN.pause3, C.BTN.pause7, C.BTN.pauseUntil],
      });
    case "time": {
      const sched = await ctx.families.schedules.getByChild(child.id);
      await setState("active", {}, child.id);
      return send(ctx, {
        kind: "list",
        body: C.chooseTime(sched?.localTime ?? "19:30"),
        button: "Izberi uro",
        rows: [
          ...C.TIMES.map((t) => ({ id: `time:${t}`, title: t })),
          { id: "time:other", title: "Druga ura (napišeš)" },
        ],
      });
    }
    case "listen":
      await setState("active", {}, child.id);
      return listen(ctx, child);
    case "audio":
      await setState("active", {}, child.id);
      return sendAudio(ctx, await latestStory(ctx, child));
    case "theme":
      await setState("active", {}, child.id);
      return sendThemes(ctx, child);
    case "name":
      await setState("await_name", {}, child.id);
      return say(ctx, C.NAME_ASK, []);
    case "addchild":
      return addChild(ctx, children);
    case "feedback":
      await setState("await_feedback");
      return say(ctx, C.FEEDBACK_ASK, []);
    case "help":
      return say(ctx, C.HELP);
    case "delete":
      return send(ctx, {
        kind: "buttons",
        body: C.DELETE_ASK,
        buttons: [C.BTN.deleteYes, C.BTN.deleteNo],
      });
    default:
      return sendMenu(ctx, child);
  }
}

async function sendMenu(ctx: Ctx, child: Child | undefined) {
  const sched = child ? await ctx.families.schedules.getByChild(child.id) : null;
  const latest = child ? await latestStory(ctx, child) : null;
  const intro = [
    latest && C.LISTEN(latest.episode.title, await playerUrl(ctx, latest.story, latest.episode)),
    child && !(await sentToday(ctx, child)) && C.TODAY_COMMAND,
    C.MENU_BODY,
  ];
  return send(ctx, {
    kind: "list",
    body: intro.filter(Boolean).join("\n\n"),
    button: "Odpri meni",
    rows: C.MENU_ROWS(sched?.localTime ?? "19:30"),
  });
}

async function sendThemes(ctx: Ctx, child: Child) {
  const settings = await ctx.repo.settings.get();
  const worlds = (await eligibleWorlds(ctx.repo, settings.minWorldStock)).slice(0, 10);
  const current = child.currentWorldId ? await ctx.repo.worlds.get(child.currentWorldId) : null;
  if (!worlds.length) return say(ctx, C.NO_OTHER_THEMES);
  return send(ctx, {
    kind: "list",
    body: C.chooseTheme(current?.name ?? null),
    button: "Izberi temo",
    rows: worlds.map((w) => ({
      id: `theme:${w.id}`,
      title: w.name.slice(0, 24),
      description: w.description.slice(0, 72),
    })),
  });
}

/** Druga tema: nov svet, napredek v starem se ohrani; nocojšnja neposlana pravljica se zamenja. */
async function changeTheme(ctx: Ctx, child: Child, worldId: string) {
  const world = await ctx.repo.worlds.get(worldId);
  if (!world) return sendThemes(ctx, child);
  await ctx.families.children.update(child.id, { currentWorldId: world.id });
  if (!(await ctx.families.progress.get(child.id, world.id))) {
    await ctx.families.progress.save({
      childId: child.id,
      worldId: world.id,
      nextNumber: 1,
      lastEpisodeId: null,
    });
  }
  const tonight = await ctx.families.stories.getByChildDate(child.id, localDate(ctx.now()));
  if (tonight && tonight.status === "assigned") {
    const next = await nextEpisodeFor(ctx.repo, ctx.families, child.id, world.id);
    if (next) {
      await ctx.families.stories.update(tonight.id, {
        episodeId: next.episode.id,
        isRepeat: next.isRepeat,
      });
    } else {
      await ctx.families.stories.update(tonight.id, { status: "cancelled" });
    }
  }
  const sched = await ctx.families.schedules.getByChild(child.id);
  return say(ctx, C.THEME_CHANGED(sched?.localTime ?? "19:30", world.name));
}

/** Druga ura: velja že nocoj, če nocojšnja še ni poslana in nova ura še ni mimo (DECISIONS #48). */
async function changeTime(ctx: Ctx, child: Child, hhmm: string) {
  if (
    !C.TIMES.includes(hhmm) &&
    (minutesOf(hhmm) < minutesOf(EARLIEST) || minutesOf(hhmm) > minutesOf(LATEST_CHOICE))
  ) {
    return say(ctx, C.TIME_INVALID, [C.BTN.menu]);
  }
  const sched = await ctx.families.schedules.getByChild(child.id);
  await ctx.families.schedules.upsert({
    parentId: ctx.parent.id,
    childId: child.id,
    localTime: hhmm,
    timezone: TZ,
    isActive: true,
    pausedUntil: sched?.pausedUntil ?? null,
  });
  const today = localDate(ctx.now());
  const tonight = await ctx.families.stories.getByChildDate(child.id, today);
  const waits = tonight?.status === "assigned";
  const fromTomorrow = isPastToday(ctx, hhmm) || Boolean(tonight && !waits);
  if (waits && !fromTomorrow)
    await ctx.families.stories.update(tonight.id, { scheduledFor: zonedToUtc(today, hhmm) });
  const oldTime = waits && fromTomorrow ? localTime(new Date(tonight.scheduledFor)) : null;
  return say(ctx, C.TIME_CHANGED(hhmm, fromTomorrow, oldTime));
}

async function skipTonight(ctx: Ctx, children: Child[]) {
  const until = children[0] && (await pauseEnd(ctx, children[0]));
  if (until !== undefined) return sayPaused(ctx, until);
  const today = localDate(ctx.now());
  let skipped = false;
  for (const c of children) {
    const s = await ctx.families.stories.getByChildDate(c.id, today);
    if (s && s.status === "assigned") {
      await ctx.families.stories.update(s.id, { status: "skipped" });
      skipped = true;
    } else if (!s) {
      // Pravljica še ni dodeljena (pred 15:30): premor do polnoči.
      const sched = await ctx.families.schedules.getByChild(c.id);
      if (sched)
        await ctx.families.schedules.upsert({
          ...sched,
          pausedUntil: zonedToUtc(addDays(today, 1), "00:00"),
        });
      skipped = true;
    }
  }
  const sched = children[0] ? await ctx.families.schedules.getByChild(children[0].id) : null;
  return say(ctx, skipped ? C.SKIPPED(sched?.localTime ?? "19:30") : C.NOTHING_TO_SKIP);
}

const PAUSE_FOREVER = "2100-01-01T00:00:00.000Z";

async function pause(ctx: Ctx, days: number | null) {
  const today = localDate(ctx.now());
  const until = days ? zonedToUtc(addDays(today, days), "00:00") : PAUSE_FOREVER;
  for (const c of await ctx.families.children.list(ctx.parent.id)) {
    const sched = await ctx.families.schedules.getByChild(c.id);
    if (sched) await ctx.families.schedules.upsert({ ...sched, pausedUntil: until });
    const s = await ctx.families.stories.getByChildDate(c.id, today);
    if (s && s.status === "assigned")
      await ctx.families.stories.update(s.id, { status: "skipped" });
  }
  return sayPaused(ctx, days ? formatSlDate(addDays(today, days)) : null);
}

async function resume(ctx: Ctx) {
  const children = await ctx.families.children.list(ctx.parent.id);
  for (const c of children) {
    const sched = await ctx.families.schedules.getByChild(c.id);
    if (sched) await ctx.families.schedules.upsert({ ...sched, pausedUntil: null });
  }
  await restoreTonight(ctx, children, "skipped");
  return say(ctx, C.RESUMED(...(await nextTime(ctx, children[0]))));
}

async function addChild(ctx: Ctx, children: Child[]) {
  if (children.length >= MAX_CHILDREN) return say(ctx, C.CHILD_LIMIT);
  const settings = await ctx.repo.settings.get();
  const world = await defaultWorld(ctx.repo, settings.minWorldStock);
  const firstSched = children[0] ? await ctx.families.schedules.getByChild(children[0].id) : null;
  const child = await ctx.families.children.create({
    parentId: ctx.parent.id,
    nickname: null,
    position: children.length + 1,
    isActive: true,
    currentWorldId: world?.id ?? null,
  });
  await ctx.families.schedules.upsert({
    parentId: ctx.parent.id,
    childId: child.id,
    localTime: firstSched?.localTime ?? settings.defaultDeliveryTime,
    timezone: TZ,
    isActive: true,
    pausedUntil: null,
  });
  await say(ctx, C.CHILD_ADDED, []);
  return sendStep4(ctx, child);
}

/** Dan in ura naslednje večerne pravljice. */
async function nextTime(ctx: Ctx, child: Child): Promise<["nocoj" | "jutri", string]> {
  const tonight = await eveningAhead(ctx, child);
  if (tonight) return ["nocoj", tonight];
  return ["jutri", (await ctx.families.schedules.getByChild(child.id))?.localTime ?? "19:30"];
}

/** Odgovor na »kdaj pride?«. */
async function sayWhen(ctx: Ctx, child: Child) {
  const until = await pauseEnd(ctx, child);
  if (until !== undefined) return sayPaused(ctx, until);
  return say(ctx, C.NEXT_STORY(...(await nextTime(ctx, child))), [
    C.BTN.otherTime,
    C.BTN.listen,
    C.BTN.menu,
  ]);
}

/** Zadnja poslana pravljica otroka. */
async function latestStory(ctx: Ctx, child: Child) {
  const story = (await ctx.families.stories.list({ childId: child.id }))
    .filter((s) => PLAYABLE_STATUSES.includes(s.status))
    .sort((a, b) => b.scheduledFor.localeCompare(a.scheduledFor))[0];
  const episode = story && (await ctx.repo.episodes.get(story.episodeId));
  return episode?.audioPath ? { story, episode } : null;
}

/** Že poslana pravljica te družine po ID-ju iz gumba. */
async function sentStory(ctx: Ctx, id: string) {
  const story = (await ctx.families.stories.list({ parentId: ctx.parent.id })).find(
    (s) => s.id === id && PLAYABLE_STATUSES.includes(s.status),
  );
  const episode = story && (await ctx.repo.episodes.get(story.episodeId));
  return story && episode?.audioPath ? { story, episode } : null;
}

/** »Pošlji kot zvok« nosi svojo pravljico: pri dveh otrocih prideta zvečer dve sporočili. */
const audioButton = (story: Story): WaButton => ({
  ...C.BTN.sendAudio,
  id: `${C.BTN.sendAudio.id}:${story.id}`,
});

const sentToday = async (ctx: Ctx, child: Child) => {
  const story = await ctx.families.stories.getByChildDate(child.id, localDate(ctx.now()));
  return Boolean(story && PLAYABLE_STATUSES.includes(story.status));
};

/** »Poslušaj zdaj«: današnja pravljica takoj; če je že poslana, povezava do nje. */
async function listen(ctx: Ctx, child: Child | undefined, intro?: string) {
  if (!child) return say(ctx, C.NO_AUDIO, [C.BTN.menu]);
  const latest = await latestStory(ctx, child);
  if (!latest || !(await sentToday(ctx, child))) return sendToday(ctx, child, [C.BTN.menu]);
  const link = C.LISTEN(latest.episode.title, await playerUrl(ctx, latest.story, latest.episode));
  return say(ctx, intro ? `${intro}\n\n${link}` : link, [
    C.BTN.menu,
    audioButton(latest.story),
    C.BTN.otherTheme,
  ]);
}

/** Pozdrav ne porabi današnje pravljice: samo ponudi jo. */
async function hello(ctx: Ctx, children: Child[], current: Child | undefined) {
  for (const child of children) {
    if (!(await sentToday(ctx, child)))
      return say(ctx, `${C.HELLO} ${C.TODAY_WAITING(await eveningAhead(ctx, child))}`);
  }
  return listen(ctx, current, C.HELLO);
}

/** ZVOK / »Pošlji kot zvok«: MP3 poslane pravljice kot zvočno sporočilo. */
async function sendAudio(ctx: Ctx, sent: { story: Story; episode: Episode } | null) {
  if (!sent) return say(ctx, C.NO_AUDIO, [C.BTN.menu]);
  const { story, episode } = sent;
  const url = await playerUrl(ctx, story, episode);
  return send(ctx, {
    kind: "audio",
    url: `${url.replace("/p/", "/api/player/")}/audio`,
    title: episode.title,
  });
}

async function deleteAll(ctx: Ctx) {
  await say(ctx, C.DELETED, []);
  await ctx.families.consents.revokeAll(ctx.parent.id);
  await ctx.families.parents.remove(ctx.parent.id);
}

/* ---------------- pomožno ---------------- */

const BAD_NAME = /(https?:|www\.|\d|@|kurac|pizda|jebi|fuck|shit)/i;
export function validName(name: string): boolean {
  return /^[\p{L}][\p{L}\s'-]{0,19}$/u.test(name) && !BAD_NAME.test(name);
}

/** Stalna gumba pod odgovori: WhatsApp pripetega menija nima, zato gre z vsakim odgovorom. */
export const NAV = [C.BTN.listen, C.BTN.menu];

async function say(ctx: Ctx, body: string, buttons: WaButton[] = NAV) {
  return send(ctx, buttons.length ? { kind: "buttons", body, buttons } : { kind: "text", body });
}

async function send(ctx: Ctx | (EngineDeps & { parent: Parent }), payload: WaPayload) {
  if (!ctx.parent.phoneE164) return;
  await ctx.wa.send(ctx.parent.id, ctx.parent.phoneE164, payload);
}

export const isDelivering = (p: Parent) => DELIVERING_STATUSES.includes(p.status);
