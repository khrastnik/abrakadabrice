import { describe, expect, it } from "vitest";
import { nextStoryLabel } from "@/modules/families/status";

const at = (hhmmUtc: string) => new Date(`2026-12-09T${hhmmUtc}:00Z`); // pozimi UTC+1
const sched = { localTime: "19:30", pausedUntil: null, isActive: true };
const active = { status: "beta" as const };

describe("vrstica »Naslednja pravljica« v klepetu", () => {
  it("nocoj pred uro, jutri po uri ali po poslani", () => {
    expect(
      nextStoryLabel({ parent: active, schedule: sched, todayStory: null, now: at("15:00") }),
    ).toBe("Naslednja pravljica: nocoj ob 19:30.");
    expect(
      nextStoryLabel({ parent: active, schedule: sched, todayStory: null, now: at("19:00") }),
    ).toBe("Naslednja pravljica: jutri ob 19:30.");
    expect(
      nextStoryLabel({
        parent: active,
        schedule: sched,
        todayStory: { status: "sent" },
        now: at("10:00"),
      }),
    ).toBe("Naslednja pravljica: jutri ob 19:30.");
  });
  it("onboarding, STOP in premor", () => {
    expect(
      nextStoryLabel({
        parent: { status: "onboarding" },
        schedule: null,
        todayStory: null,
        now: at("10:00"),
      }),
    ).toContain("Da, začni");
    expect(
      nextStoryLabel({
        parent: { status: "stopped" },
        schedule: sched,
        todayStory: null,
        now: at("10:00"),
      }),
    ).toContain("ZAČNI");
    expect(
      nextStoryLabel({
        parent: active,
        schedule: { ...sched, pausedUntil: "2026-12-12T12:00:00Z" },
        todayStory: null,
        now: at("10:00"),
      }),
    ).toMatch(/^Premor do /);
  });
});
