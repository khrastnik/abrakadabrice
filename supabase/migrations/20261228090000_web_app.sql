-- Spletna aplikacija /poslusaj (starši brez WhatsAppa): naročnine na obvestila, dnevna obvestila, ključi.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 2000),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_parent_idx on public.push_subscriptions (parent_id);

-- Eno obvestilo na družino in dan; vrstica nastane pred pošiljanjem in prepreči podvajanje.
create table public.web_notices (
  parent_id uuid not null references public.parents (id) on delete cascade,
  notice_date date not null,
  status text not null check (status in ('sending', 'sent', 'failed', 'skipped')),
  attempts smallint not null default 0,
  next_attempt_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  primary key (parent_id, notice_date)
);

-- Ključi, ki jih ustvari strežnik (VAPID za obvestila). Brez pravil RLS: bere jih samo service role.
create table public.server_keys (
  name text primary key,
  value jsonb not null,
  created_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['push_subscriptions', 'web_notices', 'server_keys'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
  foreach t in array array['push_subscriptions', 'web_notices'] loop
    execute format(
      'create policy admin_all on public.%I for all to authenticated using (private.is_admin()) with check (private.is_admin())',
      t
    );
  end loop;
end;
$$;

revoke all on public.server_keys from anon, authenticated;
