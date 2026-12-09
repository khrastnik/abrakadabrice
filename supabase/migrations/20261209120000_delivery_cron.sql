-- Samodejna dostava: pg_cron vsako minuto pokliče runner /api/internal/jobs/run (DECISIONS #30).
-- Skrivnosti NISO v migraciji: URL in Bearer sta v Supabase Vault (abk_runner_url, abk_cron_secret),
-- nastavi ju lastnik/agent prek SQL (vault.create_secret). Brez njiju job ne naredi ničesar.
--
-- Okno 13:00–21:59 UTC = 14:00–22:59 pozimi in 15:00–23:59 poleti v Ljubljani: pokrije dodelitev
-- ob 15:30 in pošiljanje do 21:45 v obeh časovnih pasovih.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function private.run_delivery_job()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  runner_url text;
  bearer text;
begin
  select decrypted_secret into runner_url from vault.decrypted_secrets where name = 'abk_runner_url';
  select decrypted_secret into bearer from vault.decrypted_secrets where name = 'abk_cron_secret';
  if runner_url is null or bearer is null then
    return;
  end if;
  perform net.http_post(
    url := runner_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || bearer
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end;
$$;

revoke all on function private.run_delivery_job() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'abk-delivery-runner';
select cron.schedule('abk-delivery-runner', '* 13-21 * * *', 'select private.run_delivery_job()');

-- Zgodovina cron in pg_net raste; počisti starejše od 7 dni enkrat na dan.
select cron.unschedule(jobid) from cron.job where jobname = 'abk-cron-cleanup';
select cron.schedule(
  'abk-cron-cleanup',
  '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$
);
