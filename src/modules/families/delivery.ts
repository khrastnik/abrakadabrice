import type { EngineDeps } from "./engine";
import { deliverStory, isDelivering } from "./engine";
import { ensureStockedWorld, nextEpisodeFor } from "./library";
import { isWebParent, type Story } from "./types";
import { addDays, LATEST_SEND, localDate, localTime, minutesOf, zonedToUtc } from "./time";

export type AssignResult = {
  date: string;
  assigned: number;
  skipped: { childId: string; reason: string }[];
};

/**
 * Dnevna dodelitev (PRD: ob 15:30): vsak aktiven otrok dobi naslednjo objavljeno epizodo
 * svojega sveta. Idempotentno: (child_id, delivery_date) je unikaten.
 */
export async function assignForDate(deps: EngineDeps, date: string): Promise<AssignResult> {
  const settings = await deps.repo.settings.get();
  const result: AssignResult = { date, assigned: 0, skipped: [] };
  for (const child of await deps.families.children.listActive()) {
    const skip = (reason: string) => result.skipped.push({ childId: child.id, reason });
    const parent = await deps.families.parents.get(child.parentId);
    if (!parent || !isDelivering(parent)) {
      skip(`starš: ${parent?.status ?? "ne obstaja"}`);
      continue;
    }
    // V spletni aplikaciji pravljica čaka, dokler je starš ne predvaja; obvestilo pošlje notifyWeb.
    if (isWebParent(parent)) continue;
    if (await deps.families.stories.getByChildDate(child.id, date)) continue;
    const sched = await deps.families.schedules.getByChild(child.id);
    if (!sched || !sched.isActive) {
      skip("brez urnika");
      continue;
    }
    const scheduledFor = zonedToUtc(date, sched.localTime, sched.timezone);
    if (sched.pausedUntil && sched.pausedUntil > scheduledFor) {
      skip("premor");
      continue;
    }
    const worldId = await ensureStockedWorld(
      deps.repo,
      deps.families,
      child,
      settings.minWorldStock,
    );
    if (!worldId) {
      skip("ni objavljenih epizod");
      continue;
    }
    const next = await nextEpisodeFor(deps.repo, deps.families, child.id, worldId);
    if (!next) {
      skip("ni objavljenih epizod");
      continue;
    }
    try {
      await deps.families.stories.create({
        parentId: parent.id,
        childId: child.id,
        episodeId: next.episode.id,
        deliveryDate: date,
        scheduledFor,
        kind: next.episode.kind === "pilot" ? "pilot" : "regular",
        isRepeat: next.isRepeat,
        status: "assigned",
      });
      result.assigned++;
    } catch (e) {
      // Vzporeden zagon je že dodelil (unikaten ključ) – ni napaka.
      if (!/duplicate key/.test((e as Error).message)) throw e;
    }
  }
  return result;
}

export type SendResult = { sent: number; skipped: number; failed: number };

/**
 * Pošiljanje ob uri dostave. Pavza, STOP in status se preverijo tik pred pošiljanjem (PRD).
 * `force` pošlje vse nocojšnje dodeljene takoj (admin: »Simuliraj večer«).
 */
/** Ponovni poskusi po neuspelem pošiljanju (minute od prejšnjega poskusa): skupaj 3 v 60 minutah. */
export const RETRY_DELAYS_MIN = [5, 15, 30];

/** Neuspel poskus: zapiše napako in čas naslednjega poskusa (brez njega je napaka končna). */
async function markFailed(deps: EngineDeps, story: Story, error: string) {
  const attempts = (story.attempts ?? 0) + 1;
  const delay = RETRY_DELAYS_MIN[attempts - 1];
  await deps.families.stories.update(story.id, {
    status: "failed",
    attempts,
    lastError: error.slice(0, 500),
    nextAttemptAt: delay ? new Date(deps.now().getTime() + delay * 60_000).toISOString() : null,
  });
}

/** Stanje sporočila iz webhooka prenese na dostavo. Poslušane ali zaključene dostave ne spreminja. */
export async function applyDeliveryStatus(
  deps: EngineDeps,
  storyId: string,
  status: string,
  errorCode: string | null,
) {
  const story = await deps.families.stories.get(storyId);
  if (story?.status !== "sent") return;
  if (status === "delivered" || status === "read") {
    await deps.families.stories.update(storyId, { status: "delivered" });
  } else if (status === "failed") {
    await markFailed(deps, story, `WhatsApp ${errorCode ?? "napaka"}: sporočilo ni dostavljeno`);
  }
}

export async function sendDue(
  deps: EngineDeps,
  opts: { force?: boolean; date?: string } = {},
): Promise<SendResult> {
  const now = deps.now();
  const nowIso = now.toISOString();
  const today = opts.date ?? localDate(now);
  const result: SendResult = { sent: 0, skipped: 0, failed: 0 };
  const due: Story[] = [
    ...(await deps.families.stories.list({ date: today, status: "assigned" })).filter(
      (s) => opts.force || s.scheduledFor <= nowIso,
    ),
    ...(await deps.families.stories.list({ date: today, status: "failed" })).filter(
      (s) => s.nextAttemptAt && (opts.force || s.nextAttemptAt <= nowIso),
    ),
  ];
  const tooLate = minutesOf(localTime(now)) > minutesOf(LATEST_SEND);
  for (const story of due) {
    const parent = await deps.families.parents.get(story.parentId);
    const sched = await deps.families.schedules.getByChild(story.childId);
    const paused = sched?.pausedUntil && sched.pausedUntil > nowIso;
    if (!parent || !isDelivering(parent) || paused) {
      await deps.families.stories.update(story.id, {
        status: paused ? "skipped" : "cancelled",
        nextAttemptAt: null,
      });
      result.skipped++;
      continue;
    }
    if (tooLate && !opts.force) {
      // Po 21:45 ne pošiljamo več; pravljica ostane v predvajalniku.
      await deps.families.stories.update(story.id, {
        status: "failed",
        nextAttemptAt: null,
        lastError: story.lastError ?? "Prepozno za pošiljanje (po 21:45).",
      });
      result.failed++;
      continue;
    }
    try {
      await deliverStory({ ...deps, parent }, story, "evening");
      if (story.status === "failed") {
        await deps.families.stories.update(story.id, { nextAttemptAt: null });
      }
      result.sent++;
    } catch (e) {
      await markFailed(deps, story, (e as Error).message);
      result.failed++;
    }
  }
  return result;
}

/**
 * Simulacija (admin, simuliran WhatsApp): prvi naslednji dan brez dodeljenih pravljic se dodeli
 * in takoj pošlje. Omogoča preizkus več večerov zapored brez čakanja.
 */
export async function simulateNextEvening(deps: EngineDeps) {
  const today = localDate(deps.now());
  for (let d = 1; d <= 60; d++) {
    const date = addDays(today, d);
    const assign = await assignForDate(deps, date);
    if (assign.assigned > 0) {
      const send = await sendDue(deps, { force: true, date });
      return { date, assign, send };
    }
    if (assign.skipped.length && !assign.skipped.some((x) => x.reason === "premor")) {
      return { date, assign, send: { sent: 0, skipped: 0, failed: 0 } };
    }
  }
  return null;
}

/** Runner (cron vsako minuto): po 15:30 dodeli današnje, nato pošlje zapadle. */
export async function runScheduler(deps: EngineDeps) {
  const now = deps.now();
  const today = localDate(now);
  const assign =
    minutesOf(localTime(now)) >= minutesOf("15:30") ? await assignForDate(deps, today) : null;
  const send = await sendDue(deps);
  return { today, assign, send };
}
