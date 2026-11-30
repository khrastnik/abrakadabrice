import { z } from "zod";
import { WORLD_LIMITS } from "./types";

const trimmed = z.string().transform((s) => s.trim());
const csv = z.string().transform((s) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean),
);

export const worldFormSchema = z.object({
  name: trimmed.pipe(
    z
      .string()
      .min(1, "Ime je obvezno")
      .max(WORLD_LIMITS.name, `Ime: največ ${WORLD_LIMITS.name} znakov`),
  ),
  description: trimmed.pipe(
    z.string().max(WORLD_LIMITS.description, `Opis: največ ${WORLD_LIMITS.description} znakov`),
  ),
  status: z.enum(["draft", "onboarding", "archived"]),
  setting: trimmed,
  aiRules: trimmed,
  ritual: trimmed,
  heroName: trimmed,
  heroKind: trimmed,
  heroTrait: trimmed,
  heroFlaw: trimmed,
  places: csv,
  forbidden: csv,
  narrators: csv,
  characters: z
    .string()
    .transform((s) => JSON.parse(s || "[]") as unknown)
    .pipe(
      z.array(
        z
          .object({ name: trimmed, kind: trimmed, trait: trimmed })
          .refine((c) => c.name.length > 0, "Lik mora imeti ime"),
      ),
    ),
});
