import type { EngineDeps } from "./engine";
import { isDelivering } from "./engine";
import type { Parent, Schedule, Story } from "./types";
import { formatSlDate, LATEST_SEND, localDate, localTime, minutesOf } from "./time";

/**
 * Ena vrstica za starša v simuliranem klepetu: kdaj pride naslednja pravljica.
 * Samo za simulacijo (v pravem WhatsAppu te vrstice ni).
 */
export function nextStoryLabel(input: {
  parent: Pick<Parent, "status">;
  schedule: Pick<Schedule, "localTime" | "pausedUntil" | "isActive"> | null;
  todayStory: Pick<Story, "status"> | null;
  now: Date;
}): string | null {
  const { parent, schedule, todayStory, now } = input;
  if (parent.status === "onboarding") return "Za začetek tapni »Da, začni ✨«.";
  if (parent.status === "stopped")
    return "Pošiljanje je ustavljeno. Za ponovni začetek napiši ZAČNI.";
  if (!isDelivering(parent as Parent) || !schedule || !schedule.isActive) return null;
  if (schedule.pausedUntil && schedule.pausedUntil > now.toISOString()) {
    return `Premor do ${formatSlDate(localDate(new Date(schedule.pausedUntil)))}.`;
  }
  const t = schedule.localTime;
  const nowMin = minutesOf(localTime(now));
  const doneToday =
    (todayStory && todayStory.status !== "assigned") ||
    nowMin >= minutesOf(t) ||
    nowMin > minutesOf(LATEST_SEND);
  return `Naslednja pravljica: ${doneToday ? "jutri" : "nocoj"} ob ${t}.`;
}

/** Isto, prebrano iz repozitorija (prvi otrok družine). */
export async function nextStoryLabelFor(
  deps: Pick<EngineDeps, "families" | "now">,
  parent: Parent,
): Promise<string | null> {
  const [child] = await deps.families.children.list(parent.id);
  const schedule = child ? await deps.families.schedules.getByChild(child.id) : null;
  const todayStory = child
    ? await deps.families.stories.getByChildDate(child.id, localDate(deps.now()))
    : null;
  return nextStoryLabel({ parent, schedule, todayStory, now: deps.now() });
}
