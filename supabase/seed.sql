-- Samo za lokalni razvoj (ne teče na oddaljeni bazi). Izmišljene družine.
insert into public.parents (id, phone_e164, display_name, status, source)
values
  ('00000000-0000-4000-8000-000000000001', '+38640000001', 'Testna Maja', 'beta', 'seed'),
  ('00000000-0000-4000-8000-000000000002', '+38640000002', 'Testni Rok', 'paused', 'seed')
on conflict do nothing;

insert into public.children (id, parent_id, nickname, position)
values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'Zala', 1),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', null, 2),
  ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000002', 'Tim', 1)
on conflict do nothing;

insert into public.delivery_schedules (parent_id, child_id, local_time)
select c.parent_id, c.id, '19:30' from public.children c
on conflict do nothing;

insert into public.child_progress (child_id, world_template_id, next_number)
select c.id, w.id, 1
from public.children c
cross join lateral (
  select id from public.world_templates where slug = 'sepetajoci-gozd'
) w
on conflict do nothing;
