import { RETRY_DELAYS_MIN } from "../families/delivery";
import { isDelivering } from "../families/engine";
import { LATEST_SEND, localDate, localTime, minutesOf } from "../families/time";
import { isWebParent, type PushSubscriptionRow } from "../families/types";
import { eveningPush } from "./copy";
import { PushGoneError, type PushClient, type PushPayload } from "./push";
import { familySchedule, todayFor, type WebDeps } from "./service";

export type NotifyDeps = WebDeps & { push: PushClient };
export type NotifyResult = { sent: number; failed: number };

/** Obvestilo, ki ga runner zaradi izpada ne odda v eni uri, tisti večer odpade. */
const WINDOW_MIN = 60;

/** Zasedba velja toliko časa; če zagon vmes pade, obvestilo prevzame naslednji (zagon traja ≤ 60 s). */
const LEASE_MIN = 3;
/** Toliko družin hkrati, da počasna potisna storitev ne zadrži drugih. */
const PARALLEL = 10;

/** Pošlje na vse naprave; prehodno napako takoj ponovi enkrat. Izklopljene naprave odstrani. */
export async function pushToDevices(
  deps: Pick<NotifyDeps, "families" | "push">,
  devices: PushSubscriptionRow[],
  payload: PushPayload,
): Promise<{ delivered: number; error: string | null }> {
  let delivered = 0;
  let error: string | null = null;
  await Promise.all(
    devices.map(async (d) => {
      const send = () => deps.push.send(d, payload);
      try {
        await send().catch((e) => {
          if (e instanceof PushGoneError) throw e;
          return send();
        });
        delivered++;
      } catch (e) {
        if (e instanceof PushGoneError) await deps.families.push.remove(d.endpoint);
        else error = (e as Error).message;
      }
    }),
  );
  return { delivered, error };
}

/**
 * Večerno obvestilo spletne aplikacije (runner vsako minuto): eno na družino in dan ob izbrani
 * uri, samo če kateri od otrok današnje pravljice še ni začel. Ponovni poskusi kot pri WhatsAppu.
 * Napaka pri eni družini ne ustavi drugih.
 */
export async function notifyWeb(deps: NotifyDeps): Promise<NotifyResult> {
  const now = deps.now();
  const result: NotifyResult = { sent: 0, failed: 0 };
  if (minutesOf(localTime(now)) > minutesOf(LATEST_SEND)) return result;

  const byParent = new Map<string, PushSubscriptionRow[]>();
  for (const s of await deps.families.push.list())
    byParent.set(s.parentId, [...(byParent.get(s.parentId) ?? []), s]);

  const queue = [...byParent];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      try {
        const outcome = await notifyFamily(deps, now, ...next);
        if (outcome) result[outcome]++;
      } catch (e) {
        console.error("obvestilo", next[0], e);
        result.failed++;
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return result;
}

async function notifyFamily(
  deps: NotifyDeps,
  now: Date,
  parentId: string,
  devices: PushSubscriptionRow[],
): Promise<keyof NotifyResult | null> {
  const { families } = deps;
  const today = localDate(now);
  const inMin = (m: number) => new Date(now.getTime() + m * 60_000).toISOString();

  const parent = await families.parents.get(parentId);
  if (!parent || !isWebParent(parent) || !isDelivering(parent)) return null;
  const children = await families.children.list(parentId);
  const sched = await familySchedule(deps, children);
  if (!sched || (sched.pausedUntil && sched.pausedUntil > now.toISOString())) return null;
  const since = minutesOf(localTime(now)) - minutesOf(sched.localTime);
  const notice = await families.notices.get(parentId, today);
  const retry =
    (notice?.status === "failed" || notice?.status === "sending") &&
    notice.nextAttemptAt !== null &&
    notice.nextAttemptAt <= now.toISOString();
  if (notice ? !retry : since < 0 || since > WINDOW_MIN) return null;

  const waiting: Parameters<typeof eveningPush>[0] = [];
  for (const c of children) {
    const t = await todayFor(deps, c);
    if (t && !t.story)
      waiting.push({ id: c.id, name: c.nickname, title: t.episode.title, isRepeat: t.isRepeat });
  }
  if (!waiting.length) return null;
  const lease = inMin(LEASE_MIN);
  if (notice)
    await families.notices.update(parentId, today, { status: "sending", nextAttemptAt: lease });
  else if (!(await families.notices.claim(parentId, today, "sending", lease))) return null;

  const { delivered, error } = await pushToDevices(deps, devices, eveningPush(waiting));
  if (delivered || !error) {
    await families.notices.update(parentId, today, {
      status: delivered ? "sent" : "skipped",
      nextAttemptAt: null,
      lastError: null,
    });
    return delivered ? "sent" : null;
  }
  const attempts = (notice?.attempts ?? 0) + 1;
  const delay = RETRY_DELAYS_MIN[attempts - 1];
  await families.notices.update(parentId, today, {
    status: "failed",
    attempts,
    lastError: error.slice(0, 500),
    nextAttemptAt: delay ? inMin(delay) : null,
  });
  return "failed";
}
