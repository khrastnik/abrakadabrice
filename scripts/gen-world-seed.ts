// Ustvari SQL za seed svetov iz src/modules/worlds/seed-data.ts.
// Uporaba: pnpm exec tsx scripts/gen-world-seed.ts > supabase/migrations/<ts>_seed_worlds.sql
import { SEED_WORLDS } from "../src/modules/worlds/seed-data";

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const j = (v: unknown) => `${q(JSON.stringify(v))}::jsonb`;
const arr = (a: string[]) => `array[${a.map(q).join(", ")}]::text[]`;

const rows = SEED_WORLDS.map(
  (w) =>
    `  (${q(w.slug)}, ${q(w.name)}, ${q(w.description)}, ${q(w.status)}::public.world_status, ${q(w.setting)}, ${j(w.hero)}, ${j(w.characters)}, ${j(w.places)}, ${q(w.ritual)}, ${q(w.aiRules)}, ${j(w.forbidden)}, ${arr(w.narrators)})`,
);

console.log(`-- Generirano s scripts/gen-world-seed.ts. Trije svetovi za beto.
insert into public.world_templates
  (slug, name, description, status, setting, hero, characters, places, ritual, ai_rules, forbidden, narrators)
values
${rows.join(",\n")}
on conflict (slug) do nothing;

insert into public.consent_texts (version, body) values
  ('wa-v2.3', ${q("Živjo! ✨ Sem Abrakadabrica. Vsak večer ob {ura} ti pošljem novo 5-minutno zvočno pravljico[ iz sveta »{svet}«], posneto z živim glasom. Temo in uro lahko kadarkoli spremeniš. Podatki: abrakadabrica.si/zasebnost. Ustaviš z besedo STOP")})
on conflict (version) do nothing;

insert into public.app_settings (key, value) values
  ('narrators', '[]'::jsonb),
  ('default_delivery_time', '"19:30"'::jsonb),
  ('beta_mode', 'true'::jsonb),
  ('beta_ignore_trial', 'true'::jsonb),
  ('teleprompter_wpm', '110'::jsonb)
on conflict (key) do nothing;`);
