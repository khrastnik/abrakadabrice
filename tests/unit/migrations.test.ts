import { describe, expect, it, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

/**
 * Sveža lokalna baza brez Dockerja (DECISIONS #3): PGlite + stub shem, ki jih ponuja Supabase.
 */
const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
create schema auth;
grant usage on schema auth to anon, authenticated;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
grant execute on all functions in schema auth to anon, authenticated;
create schema storage;
grant usage on schema storage to anon, authenticated;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid, created_at timestamptz default now()
);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated;
-- pg_cron, pg_net in Vault v PGlite niso na voljo: minimalni nadomestki (shema in podpisi).
create schema cron;
create table cron.job (jobid bigserial primary key, jobname text, schedule text, command text);
create function cron.schedule(n text, s text, c text) returns bigint language sql
  as $$ insert into cron.job (jobname, schedule, command) values (n, s, c) returning jobid $$;
create function cron.unschedule(id bigint) returns boolean language sql
  as $$ delete from cron.job where jobid = id returning true $$;
create schema net;
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int)
  returns bigint language sql as $$ select 1::bigint $$;
create schema vault;
create table vault.decrypted_secrets (name text, decrypted_secret text);
`;

/** Razširitve, ki jih PGlite nima, so zgoraj nadomeščene. */
const withoutUnavailableExtensions = (sql: string) =>
  sql.replace(/^create extension if not exists (pg_cron|pg_net)[^;]*;$/gim, "");

const dir = path.resolve(__dirname, "../../supabase");
const migrations = fs
  .readdirSync(path.join(dir, "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();

let db: PGlite;

async function asRole(role: "anon" | "authenticated", email: string | null, sql: string) {
  await db.exec(
    `set role ${role}; select set_config('request.jwt.claims', '${JSON.stringify(email ? { email, role } : { role })}', false);`,
  );
  try {
    return await db.query<Record<string, unknown>>(sql);
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claims', '', false);");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const f of migrations) {
    await db.exec(
      withoutUnavailableExtensions(fs.readFileSync(path.join(dir, "migrations", f), "utf8")),
    );
  }
  await db.exec(fs.readFileSync(path.join(dir, "seed.sql"), "utf8"));
  await db.exec("insert into public.admin_users (email) values ('admin@example.com')");
}, 60000);

describe("migracije", () => {
  it("cron za dostavo je načrtovan vsako minuto 13–21 UTC", async () => {
    const r = await db.query<{ schedule: string }>(
      "select schedule from cron.job where jobname = 'abk-delivery-runner'",
    );
    expect(r.rows).toEqual([{ schedule: "* 13-21 * * *" }]);
  });

  it("ustvarijo vse tabele iz PRD", async () => {
    const r = await db.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' order by 1",
    );
    const names = r.rows.map((x) => x.tablename);
    for (const t of [
      "parents",
      "children",
      "conversation_state",
      "world_templates",
      "story_worlds",
      "episodes",
      "episode_inputs",
      "episode_versions",
      "episode_comments",
      "recording_takes",
      "child_progress",
      "stories",
      "player_tokens",
      "listen_events",
      "feedback",
      "message_events",
      "consent_logs",
      "consent_texts",
      "jobs",
      "outbox",
      "ai_usage",
      "prompt_versions",
      "content_rules",
      "admin_audit_log",
      "delivery_schedules",
      "delivery_logs",
      "subscriptions",
      "push_subscriptions",
      "web_notices",
      "server_keys",
    ]) {
      expect(names).toContain(t);
    }
  });

  it("RLS je vklopljen na vseh tabelah", async () => {
    const r = await db.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'",
    );
    expect(r.rows.length).toBeGreaterThan(20);
    expect(r.rows.filter((x) => !x.relrowsecurity)).toEqual([]);
  });

  it("seed vsebuje 3 svetove v onboardingu", async () => {
    const r = await db.query<{ slug: string }>(
      "select slug from public.world_templates where status = 'onboarding' order by slug",
    );
    expect(r.rows.map((x) => x.slug)).toEqual(["sepetajoci-gozd", "zmajev-dol", "zvezdni-vlakec"]);
  });

  it("anon ne prebere ničesar", async () => {
    for (const t of ["world_templates", "parents", "children", "consent_texts", "app_settings"]) {
      const r = await asRole("anon", null, `select * from public.${t}`);
      expect(r.rows, t).toHaveLength(0);
    }
  });

  it("prijavljen ne-admin ne prebere ničesar, admin prebere vse", async () => {
    const stranger = await asRole(
      "authenticated",
      "tujec@example.com",
      "select * from public.parents",
    );
    expect(stranger.rows).toHaveLength(0);
    const admin = await asRole(
      "authenticated",
      "admin@example.com",
      "select * from public.parents",
    );
    expect(admin.rows.length).toBe(2);
  });

  it("ključev strežnika ne prebere niti admin", async () => {
    await db.exec("insert into public.server_keys (name, value) values ('vapid', '{}')");
    for (const [role, email] of [
      ["anon", null],
      ["authenticated", "admin@example.com"],
    ] as const) {
      await expect(asRole(role, email, "select * from public.server_keys")).rejects.toThrow(
        /permission denied/,
      );
    }
  });

  it("obvestilo spletne aplikacije je eno na družino in dan", async () => {
    const insert =
      "insert into public.web_notices (parent_id, notice_date, status) values ('00000000-0000-4000-8000-000000000001', '2026-12-28', 'sending')";
    await db.exec(insert);
    await expect(db.exec(insert)).rejects.toThrow(/duplicate key/);
  });

  it("ne-admin ne more pisati", async () => {
    await expect(
      asRole(
        "authenticated",
        "tujec@example.com",
        "insert into public.world_templates (slug, name) values ('x', 'X')",
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("unikatni ključi preprečijo podvajanje", async () => {
    await expect(
      db.exec("insert into public.parents (phone_e164) values ('+38640000001')"),
    ).rejects.toThrow(/duplicate key/);
    await db.exec("insert into public.jobs (job_type, idempotency_key) values ('x', 'k1')");
    await expect(
      db.exec("insert into public.jobs (job_type, idempotency_key) values ('x', 'k1')"),
    ).rejects.toThrow(/duplicate key/);
  });

  it("omejitve dolžine imena in opisa sveta", async () => {
    await expect(
      db.exec(
        "insert into public.world_templates (slug, name) values ('predolgo', 'Ime, ki je daljše od štiriindvajset znakov')",
      ),
    ).rejects.toThrow(/check constraint/);
  });
});
