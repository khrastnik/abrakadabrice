-- rls_auto_enable() je funkcija event triggerja `ensure_rls` (ustvari jo Supabase).
-- Ne sme biti dosegljiva prek /rpc; event trigger teče kot lastnik in izvršilne pravice ne potrebuje.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
