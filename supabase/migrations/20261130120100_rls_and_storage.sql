-- RLS: vse tabele zaprte za anon in navadne prijavljene uporabnike.
-- Admin (e-mail v admin_users) ima poln dostop prek svoje seje (DECISIONS #5).
-- service_role RLS obide (strežniški jobi, faza 6+).

do $$
declare
  t record;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('alter table public.%I force row level security', t.tablename);
    if t.tablename = 'admin_users' then
      execute 'create policy admin_read on public.admin_users for select to authenticated using (public.is_admin())';
    else
      execute format(
        'create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
        t.tablename
      );
    end if;
  end loop;
end;
$$;

revoke execute on function public.is_admin() from anon;

-- ---------- Storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('episode-audio', 'episode-audio', false, 26214400, array['audio/mpeg']),
  ('takes', 'takes', false, 26214400, array['audio/mpeg', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav']),
  ('covers', 'covers', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy admin_storage_select on storage.objects for select to authenticated
  using (bucket_id in ('episode-audio', 'takes', 'covers') and public.is_admin());
create policy admin_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('episode-audio', 'takes', 'covers') and public.is_admin());
create policy admin_storage_update on storage.objects for update to authenticated
  using (bucket_id in ('episode-audio', 'takes', 'covers') and public.is_admin());
create policy admin_storage_delete on storage.objects for delete to authenticated
  using (bucket_id in ('episode-audio', 'takes', 'covers') and public.is_admin());
