"use server";

import { revalidatePath } from "next/cache";
import { getAdminCtx } from "@/server/context";

export async function revealPhoneAction(parentId: string): Promise<string | null> {
  const ctx = await getAdminCtx();
  const p = await ctx.families.parents.get(parentId);
  await ctx.repo.audit.log({
    adminId: ctx.admin.email,
    action: "reveal_phone",
    entity: "parent",
    entityId: parentId,
  });
  return p?.phoneE164 ?? null;
}

export async function setParentStatusAction(parentId: string, status: "beta" | "stopped") {
  const ctx = await getAdminCtx();
  await ctx.families.parents.update(parentId, {
    status,
    stoppedAt: status === "stopped" ? new Date().toISOString() : null,
  });
  await ctx.repo.audit.log({
    adminId: ctx.admin.email,
    action: `status_${status}`,
    entity: "parent",
    entityId: parentId,
  });
  revalidatePath(`/admin/druzine/${parentId}`);
}
