"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getAdminCtx } from "@/server/context";
import { adminEngineDeps } from "@/server/admin-engine";
import { assignForDate, sendDue, simulateNextEvening } from "@/modules/families/delivery";
import { localDate } from "@/modules/families/time";

export type DeliveryActionResult = { ok: boolean; message: string };

async function deps() {
  const ctx = await getAdminCtx();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  return { ctx, deps: adminEngineDeps(ctx, origin) };
}

export async function assignTodayAction(): Promise<DeliveryActionResult> {
  const { deps: d } = await deps();
  const r = await assignForDate(d, localDate(d.now()));
  revalidatePath("/admin/dostava");
  const skipped = r.skipped.length
    ? `, preskočenih ${r.skipped.length} (${[...new Set(r.skipped.map((s) => s.reason))].join(", ")})`
    : "";
  return { ok: true, message: `Dodeljenih ${r.assigned}${skipped}.` };
}

export async function sendDueAction(force: boolean): Promise<DeliveryActionResult> {
  const { deps: d } = await deps();
  if (force) await assignForDate(d, localDate(d.now()));
  const r = await sendDue(d, { force });
  revalidatePath("/admin/dostava");
  return {
    ok: true,
    message: `Poslanih ${r.sent}, preskočenih ${r.skipped}, neuspelih ${r.failed}.`,
  };
}

export async function simulateNextEveningAction(): Promise<DeliveryActionResult> {
  const { deps: d } = await deps();
  const r = await simulateNextEvening(d);
  revalidatePath("/admin/dostava");
  if (!r) return { ok: false, message: "Ni otrok za dostavo." };
  return {
    ok: r.send.sent > 0,
    message: r.send.sent
      ? `Simuliran večer ${r.date}: poslanih ${r.send.sent}.`
      : `Za ${r.date} ni kaj poslati (${[...new Set(r.assign.skipped.map((x) => x.reason))].join(", ") || "ni otrok"}).`,
  };
}
