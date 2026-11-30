"use server";

import { revalidatePath } from "next/cache";
import { getAdminCtx } from "@/server/context";
import { worldFormSchema } from "@/modules/worlds/validate";

export type WorldFormState = { ok?: boolean; error?: string };

export async function saveWorld(
  id: string,
  _: WorldFormState,
  form: FormData,
): Promise<WorldFormState> {
  const ctx = await getAdminCtx();
  const fields = Object.fromEntries([...form.entries()].filter(([k]) => k !== "cover"));
  const parsed = worldFormSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues.map((i) => i.message).join(" · ") };
  const v = parsed.data;
  try {
    await ctx.repo.worlds.update(id, {
      name: v.name,
      description: v.description,
      status: v.status,
      setting: v.setting,
      aiRules: v.aiRules,
      ritual: v.ritual,
      hero: { name: v.heroName, kind: v.heroKind, trait: v.heroTrait, flaw: v.heroFlaw },
      places: v.places,
      forbidden: v.forbidden,
      narrators: v.narrators,
      characters: v.characters,
    });
    const cover = form.get("cover");
    if (cover instanceof File && cover.size > 0) {
      if (!["image/png", "image/jpeg", "image/webp"].includes(cover.type)) {
        return { error: "Naslovnica mora biti PNG, JPEG ali WebP." };
      }
      if (cover.size > 5 * 1024 * 1024) return { error: "Naslovnica je večja od 5 MB." };
      const ext = cover.type === "image/jpeg" ? "jpg" : cover.type.split("/")[1];
      const path = `${id}/cover-${Date.now()}.${ext}`;
      await ctx.storage.upload("covers", path, await cover.arrayBuffer(), cover.type);
      await ctx.repo.worlds.update(id, { coverPath: path });
    }
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath(`/admin/svetovi/${id}`);
  return { ok: true };
}
