-- Ponovni poskusi dostave (PLAN faza 6): do 3 ponovitve v 60 minutah, nato končna napaka.
alter table public.stories
  add column if not exists attempts int not null default 0,
  add column if not exists last_error text,
  add column if not exists next_attempt_at timestamptz;

create index if not exists stories_retry_idx
  on public.stories (next_attempt_at)
  where status = 'failed' and next_attempt_at is not null;
