-- Abrakadabrica: osnovni podatkovni model (PRD v2.1 + PRD v1 6.4, glej docs/DECISIONS.md #7, #8)
-- Vsi časi so timestamptz; lokalni čas dostave se računa v Europe/Ljubljana.

-- ---------- enumi ----------
create type public.parent_status as enum (
  'onboarding', 'trial', 'beta', 'active', 'past_due', 'paused', 'stopped', 'unreachable', 'deleted'
);
create type public.world_status as enum ('draft', 'onboarding', 'archived');
create type public.episode_kind as enum ('pilot', 'regular', 'special');
create type public.episode_status as enum (
  'draft', 'in_review', 'approved', 'recording', 'recorded', 'published', 'archived'
);
create type public.version_source as enum ('ai', 'manual', 'ai_comments', 'regenerate');
create type public.comment_kind as enum ('text', 'voice');
create type public.comment_status as enum ('open', 'resolved');
create type public.delivery_status as enum (
  'assigned', 'sent', 'delivered', 'listened', 'failed', 'skipped', 'cancelled'
);
create type public.job_status as enum ('pending', 'running', 'done', 'failed', 'cancelled');
create type public.message_direction as enum ('in', 'out');

-- ---------- pomožne funkcije ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- admin ----------
create table public.admin_users (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id text not null,
  action text not null,
  entity text not null,
  entity_id text,
  created_at timestamptz not null default now()
);

-- ---------- starši in otroci ----------
create table public.parents (
  id uuid primary key default gen_random_uuid(),
  phone_e164 text unique check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  phone_hash text,
  display_name text,
  timezone text not null default 'Europe/Ljubljana',
  status public.parent_status not null default 'onboarding',
  source text,
  trial_ends_at timestamptz,
  stopped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index parents_status_idx on public.parents (status);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  nickname text check (nickname is null or char_length(nickname) between 1 and 20),
  age_years smallint check (age_years is null or age_years between 0 and 12),
  age_recorded_at timestamptz,
  position smallint not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index children_parent_idx on public.children (parent_id);

create table public.conversation_state (
  parent_id uuid primary key references public.parents (id) on delete cascade,
  state text not null default 'start',
  child_id uuid references public.children (id) on delete set null,
  step_version int not null default 1,
  error_count int not null default 0,
  context jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.consent_texts (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.consent_logs (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.parents (id) on delete set null,
  phone_hash text,
  channel text not null default 'whatsapp',
  consent_type text not null default 'daily_story',
  granted boolean not null,
  consent_text text not null,
  consent_version text not null,
  source text,
  wamid text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index consent_logs_parent_idx on public.consent_logs (parent_id);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  status text not null default 'trial',
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- svetovi ----------
create table public.world_templates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (char_length(name) between 1 and 24),
  description text not null default '' check (char_length(description) <= 72),
  interests text[] not null default '{}',
  age_min smallint not null default 3,
  age_max smallint not null default 7,
  setting text not null default '',
  hero jsonb not null default '{}'::jsonb,
  companions jsonb not null default '[]'::jsonb,
  places jsonb not null default '[]'::jsonb,
  characters jsonb not null default '[]'::jsonb,
  ritual text not null default '',
  forbidden jsonb not null default '[]'::jsonb,
  ai_rules text not null default '',
  pilot_text text,
  pilot_audio_path text,
  cover_path text,
  voice_id text,
  narrators text[] not null default '{}',
  canon jsonb not null default '[]'::jsonb,
  version int not null default 1,
  status public.world_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.story_worlds (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  template_id uuid not null references public.world_templates (id),
  template_version int not null default 1,
  name text not null,
  description text,
  canon jsonb not null default '[]'::jsonb,
  characters jsonb not null default '[]'::jsonb,
  current_state jsonb not null default '{}'::jsonb,
  arc jsonb not null default '{}'::jsonb,
  open_threads jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index story_worlds_child_idx on public.story_worlds (child_id);

-- ---------- epizode (v2.1: snemamo sami) ----------
create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  world_template_id uuid not null references public.world_templates (id),
  number int check (number is null or number >= 1),
  kind public.episode_kind not null default 'regular',
  title text not null default '' check (char_length(title) <= 40),
  teaser text not null default '' check (char_length(teaser) <= 120),
  status public.episode_status not null default 'draft',
  current_version_id uuid,
  approved_version int,
  narrator text,
  duration_s numeric(8, 2),
  audio_path text,
  rating numeric(4, 2),
  summary text,
  published_at timestamptz,
  archived_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index episodes_world_number_uq
  on public.episodes (world_template_id, number) where number is not null;
create index episodes_world_status_idx on public.episodes (world_template_id, status);

create table public.episode_inputs (
  episode_id uuid primary key references public.episodes (id) on delete cascade,
  keywords text[] not null default '{}',
  outline text not null default '',
  dictation_transcript text,
  ai_note text,
  target_seconds int not null default 300 check (target_seconds between 60 and 900),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.episode_versions (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes (id) on delete cascade,
  version int not null check (version >= 1),
  title text not null default '',
  teaser text not null default '',
  sections jsonb not null,
  source public.version_source not null,
  instruction text,
  checker_result jsonb,
  prompt_version text,
  created_by text,
  created_at timestamptz not null default now(),
  unique (episode_id, version)
);

alter table public.episodes
  add constraint episodes_current_version_fk
  foreign key (current_version_id) references public.episode_versions (id) on delete set null;

create table public.episode_comments (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes (id) on delete cascade,
  version int not null,
  section_key text not null,
  quote text,
  kind public.comment_kind not null default 'text',
  text text,
  audio_path text,
  transcript text,
  status public.comment_status not null default 'open',
  resolved_in_version int,
  author_id text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index episode_comments_episode_idx on public.episode_comments (episode_id, status);

create table public.recording_takes (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes (id) on delete cascade,
  version int not null,
  section_key text not null,
  take_no int not null,
  audio_path text not null,
  duration_s numeric(8, 2) not null default 0,
  peak_db numeric(6, 2),
  is_current boolean not null default true,
  is_stale boolean not null default false,
  created_at timestamptz not null default now(),
  unique (episode_id, section_key, take_no)
);

-- ---------- napredek in dostava ----------
create table public.child_progress (
  child_id uuid not null references public.children (id) on delete cascade,
  world_template_id uuid not null references public.world_templates (id),
  next_number int not null default 1,
  last_episode_id uuid references public.episodes (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (child_id, world_template_id)
);

create table public.delivery_schedules (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  local_time time not null default '19:30',
  timezone text not null default 'Europe/Ljubljana',
  active_days smallint[] not null default '{1,2,3,4,5,6,7}',
  is_active boolean not null default true,
  paused_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (child_id)
);

-- `stories` = dostava epizode otroku (PRD v2.1)
create table public.stories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  episode_id uuid not null references public.episodes (id),
  delivery_date date not null,
  scheduled_for timestamptz not null,
  kind text not null default 'regular',
  is_repeat boolean not null default false,
  status public.delivery_status not null default 'assigned',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (child_id, delivery_date)
);

create table public.delivery_logs (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  child_id uuid references public.children (id) on delete cascade,
  story_id uuid references public.stories (id) on delete cascade,
  scheduled_for timestamptz,
  channel text not null default 'whatsapp',
  delivery_method text not null default 'template',
  provider_message_id text,
  status text not null default 'pending',
  error_code text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz
);

create table public.player_tokens (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  parent_id uuid references public.parents (id) on delete cascade,
  story_id uuid references public.stories (id) on delete cascade,
  child_id uuid references public.children (id) on delete cascade,
  episode_id uuid references public.episodes (id) on delete cascade,
  is_test boolean not null default false,
  expires_at timestamptz not null,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.listen_events (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.parents (id) on delete cascade,
  story_id uuid references public.stories (id) on delete cascade,
  token_id uuid references public.player_tokens (id) on delete cascade,
  event text not null,
  position_s numeric(8, 2),
  created_at timestamptz not null default now()
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.parents (id) on delete cascade,
  child_id uuid references public.children (id) on delete cascade,
  story_id uuid references public.stories (id) on delete cascade,
  episode_id uuid references public.episodes (id) on delete set null,
  source text not null,
  rating smallint,
  reasons text[] not null default '{}',
  text text,
  created_at timestamptz not null default now()
);

-- ---------- sporočila in opravila ----------
create table public.message_events (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.parents (id) on delete cascade,
  direction public.message_direction not null,
  type text not null,
  template_name text,
  provider_message_id text unique,
  status text,
  error_code text,
  pricing_category text,
  billable boolean,
  body text,
  payload jsonb,
  created_at timestamptz not null default now()
);

create table public.outbox (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.parents (id) on delete cascade,
  to_phone text not null,
  kind text not null,
  payload jsonb not null,
  status text not null default 'queued',
  created_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null,
  payload jsonb not null default '{}'::jsonb,
  status public.job_status not null default 'pending',
  scheduled_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  attempts int not null default 0,
  max_attempts int not null default 5,
  last_error text,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_ready_idx on public.jobs (status, scheduled_at);

-- ---------- AI in vsebina ----------
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid references public.episodes (id) on delete set null,
  step text not null,
  provider text not null,
  model text not null,
  prompt_version text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_eur numeric(10, 5) not null default 0,
  latency_ms int,
  created_at timestamptz not null default now()
);

create table public.prompt_versions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  version text not null,
  body text not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (name, version)
);

create table public.content_rules (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('banned_word', 'topic')),
  value text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- updated_at triggerji ----------
do $$
declare
  t text;
begin
  foreach t in array array[
    'app_settings', 'parents', 'children', 'conversation_state', 'subscriptions',
    'world_templates', 'story_worlds', 'episodes', 'episode_inputs', 'child_progress',
    'delivery_schedules', 'stories', 'jobs'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t
    );
  end loop;
end;
$$;
