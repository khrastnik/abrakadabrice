-- Družine in dostava: trenutni svet otroka, indeksi za dostavo in klepet.
alter table public.children
  add column if not exists current_world_id uuid references public.world_templates (id);

create index if not exists stories_due_idx on public.stories (status, scheduled_for);
create index if not exists stories_date_idx on public.stories (delivery_date);
create index if not exists message_events_parent_idx on public.message_events (parent_id, created_at);
create index if not exists player_tokens_story_idx on public.player_tokens (story_id);

insert into public.app_settings (key, value) values ('min_world_stock', '14'::jsonb)
on conflict (key) do nothing;
