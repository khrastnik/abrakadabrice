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

/** Pošlje na vse naprave; uspeh je ena dostavljena. Izklopljene naprave odstrani. */
export async function pushToDevices(
  deps: Pick<NotifyDeps, "families" | "push">,
  devices: PushSubscriptionRow[],
  payload: PushPayload,
): Promise<{ delivered: number; error: string | null }> {
  let delivered = 0;
  let error: string | null = null;
  for (const d of devices) {
    try {
      await deps.push.send(d, payload);
      delivered++;
    } catch (e) {
      if (e instanceof PushGoneError) await deps.families.push.remove(d.endpoint);
      else error = (e as Error).message;
    }
  }
  return { delivered, error };
}

/**
 * Večerno obvestilo spletne aplikacije (runner vsako minuto): eno na družino in dan ob izbrani
 * uri, samo če kateri od otrok današnje pravljice še ni začel. Ponovni poskusi kot pri WhatsAppu.
 */
export async function notifyWeb(deps: NotifyDeps): Promise<NotifyResult> {
  const { families } = deps;
  const now = deps.now();
  const today = localDate(now);
  const minute = minutesOf(localTime(now));
  const result: NotifyResult = { sent: 0, failed: 0 };
  if (minute > minutesOf(LATEST_SEND)) return result;

  const byParent = new Map<string, PushSubscriptionRow[]>();
  for (const s of await families.push.list())
    byParent.set(s.parentId, [...(byParent.get(s.parentId) ?? []), s]);

  for (const [parentId, devices] of byParent) {
    const parent = await families.parents.get(parentId);
    if (!parent || !isWebParent(parent) || !isDelivering(parent)) continue;
    const children = await families.children.list(parentId);
    const sched = await familySchedule(deps, children);
    if (!sched || (sched.pausedUntil && sched.pausedUntil > now.toISOString())) continue;
    const since = minute - minutesOf(sched.localTime);
    const notice = await families.notices.get(parentId, today);
    const retry =
      notice?.status === "failed" &&
      notice.nextAttemptAt !== null &&
      notice.nextAttemptAt <= now.toISOString();
    if (notice ? !retry : since < 0 || since > WINDOW_MIN) continue;

    const waiting: Parameters<typeof eveningPush>[0] = [];
    for (const c of children) {
      const t = await todayFor(deps, c);
      if (t && !t.story) waiting.push({ id: c.id, name: c.nickname, title: t.episode.title });
    }
    if (!waiting.length) continue;
    if (!notice && !(await families.notices.claim(parentId, today, "sending"))) continue;

    const { delivered, error } = await pushToDevices(deps, devices, eveningPush(waiting));
    if (delivered || !error) {
      await families.notices.update(parentId, today, {
        status: delivered ? "sent" : "skipped",
        nextAttemptAt: null,
        lastError: null,
      });
      result.sent += delivered ? 1 : 0;
      continue;
    }
    const attempts = (notice?.attempts ?? 0) + 1;
    const delay = RETRY_DELAYS_MIN[attempts - 1];
    await families.notices.update(parentId, today, {
      status: "failed",
      attempts,
      lastError: error.slice(0, 500),
      nextAttemptAt: delay ? new Date(now.getTime() + delay * 60_000).toISOString() : null,
    });
    result.failed++;
  }
  return result;
}
