-- is_admin() premaknjen v shemo `private`, ki je REST API ne izpostavi
-- (Supabase advisor 0028/0029: SECURITY DEFINER funkcija dosegljiva prek /rpc).

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.is_admin()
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

revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated;

do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    if t.tablename = 'admin_users' then
      execute 'drop policy if exists admin_read on public.admin_users';
      execute 'create policy admin_read on public.admin_users for select to authenticated using (private.is_admin())';
    else
      execute format('drop policy if exists admin_all on public.%I', t.tablename);
      execute format(
        'create policy admin_all on public.%I for all to authenticated using (private.is_admin()) with check (private.is_admin())',
        t.tablename
      );
    end if;
  end loop;
end;
$$;

drop policy if exists admin_storage_select on storage.objects;
drop policy if exists admin_storage_insert on storage.objects;
drop policy if exists admin_storage_update on storage.objects;
drop policy if exists admin_storage_delete on storage.objects;

create policy admin_storage_select on storage.objects for select to authenticated
  using (bucket_id in ('episode-audio', 'takes', 'covers') and private.is_admin());
create policy admin_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('episode-audio', 'takes', 'covers') and private.is_admin());
create policy admin_storage_update on storage.objects for update to authenticated
  using (bucket_id in ('episode-audio', 'takes', 'covers') and private.is_admin());
create policy admin_storage_delete on storage.objects for delete to authenticated
  using (bucket_id in ('episode-audio', 'takes', 'covers') and private.is_admin());

drop function if exists public.is_admin();
