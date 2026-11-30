-- Generirano s scripts/gen-world-seed.ts. Trije svetovi za beto.
insert into public.world_templates
  (slug, name, description, status, setting, hero, characters, places, ritual, ai_rules, forbidden, narrators)
values
  ('sepetajoci-gozd', 'Šepetajoči gozd', 'Lisička Zvezdana in prijatelji iz tihega gozda', 'onboarding'::public.world_status, 'Star, topel gozd s potokom, votlo bukvijo in jaso, kjer kresnice prižigajo luči. Nihče ni hudoben.', '{"name":"Zvezdana","kind":"lisička","trait":"radovedna, nežna","flaw":"včasih prehitro steče naprej"}'::jsonb, '[{"name":"Zvezdana","kind":"lisička","trait":"radovedna, nežna"},{"name":"Bor","kind":"ježek","trait":"malo boječ, zvest"},{"name":"Mila","kind":"kresnička","trait":"vesela, sveti z lučko"},{"name":"Modrica","kind":"sova","trait":"modra, z zvončkom kliče zvezde"}]'::jsonb, '["votla bukev","potok","jasa s kresnicami","stara korenina"]'::jsonb, 'Zvezdana se zvije v klobčič, skozi luknjo v deblu pogleda prvo zvezdo in zašepeta: »Lahko noč tudi tebi, ki poslušaš.« In gozd zaspi.', 'Gozd je varen in topel. Nihče ni hudoben, težave so majhne in se rešijo s prijaznostjo. Vsaka epizoda se konča z umirjanjem in ritualom za lahko noč.', '["lovci","požar","izgubljeni starši"]'::jsonb, array[]::text[]),
  ('zmajev-dol', 'Zmajev dol', 'Mali zmaj Iskra se uči leteti in pomagati prijateljem', 'onboarding'::public.world_status, 'Zelen dol med mehkimi hribi, tople skale, slap in travnik z regratom. Zmaji so prijazni in ne bruhajo ognja na nikogar.', '{"name":"Iskra","kind":"zmajček","trait":"pogumen, igriv","flaw":"še ne zna dobro leteti"}'::jsonb, '[{"name":"Iskra","kind":"zmajček","trait":"pogumen, igriv"},{"name":"Modrica","kind":"sova","trait":"modra, potrpežljiva"},{"name":"Tine","kind":"polž","trait":"počasen, prijazen, šaljiv"}]'::jsonb, '["topla skala","slap","regratov travnik","hrib z oblaki"]'::jsonb, 'Iskra se zvije okoli tople skale in iz nosnic spusti droben oblaček v obliki zvezde. »Lahko noč tudi tebi, ki poslušaš,« zašepeta in zapre oči.', 'Ogenj nikoli ni nevaren in ga nihče ne prižiga; Iskra spušča samo tople oblačke. Letenje se uči počasi in varno, z odraslim prijateljem ob sebi.', '["ogenj, ki gori","padci z višine","boj"]'::jsonb, array[]::text[]),
  ('zvezdni-vlakec', 'Zvezdni vlakec', 'Vlakec med planeti, ki vsak večer pelje do sanj', 'onboarding'::public.world_status, 'Majhen modri vlakec, ki tiho drsi po tirih iz zvezdnega prahu med prijaznimi planeti in lunami.', '{"name":"Luna","kind":"sprevodnica","trait":"skrbna, radovedna","flaw":"rada vse naredi sama"}'::jsonb, '[{"name":"Luna","kind":"sprevodnica","trait":"skrbna, radovedna"},{"name":"Bip","kind":"robotek","trait":"vesel, brenči"},{"name":"Kometa","kind":"mačka","trait":"zaspana, mehka"}]'::jsonb, '["zvezdni peron","planet iz marmelade","tiha luna","vagon z odejami"]'::jsonb, 'Luna ugasne velike luči in pusti prižgano le eno majhno. »Naslednja postaja: sanje. Lahko noč tudi tebi, ki poslušaš,« reče.', 'Vesolje je mirno in prijazno, brez nevarnih nesreč. Vlakec vedno varno pripelje domov. Planeti so domišljijski, brez zapletene znanosti.', '["nesreče","izguba v vesolju","pošasti"]'::jsonb, array[]::text[])
on conflict (slug) do nothing;

insert into public.consent_texts (version, body) values
  ('wa-v2.3', 'Živjo! ✨ Sem Abrakadabrica. Vsak večer ob {ura} ti pošljem novo 5-minutno zvočno pravljico[ iz sveta »{svet}«], posneto z živim glasom. Temo in uro lahko kadarkoli spremeniš. Podatki: abrakadabrica.si/zasebnost. Ustaviš z besedo STOP')
on conflict (version) do nothing;

insert into public.app_settings (key, value) values
  ('narrators', '[]'::jsonb),
  ('default_delivery_time', '"19:30"'::jsonb),
  ('beta_mode', 'true'::jsonb),
  ('beta_ignore_trial', 'true'::jsonb),
  ('teleprompter_wpm', '110'::jsonb)
on conflict (key) do nothing;
