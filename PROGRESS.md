# Napredek

Zapis, kje je razvoj ostal. Nova seja: „nadaljuj iz PROGRESS.md“.

**Stanje 2026-12-08:** faze 0–4 in simuliran WhatsApp (družine, dostava, predvajalnik, landing) so zeleni in na `main`. Samodejna dostava (Supabase cron) teče od 9. 12. Naslednje: 2FA, faza 8, faza 9 (Meta).

## Izbira sveta v /app (30. 12. 2026) ✅

- Svetovi so gumbi na prvem zaslonu; ob izbiri se zamenja današnja pravljica ali, po poslušanju, prizor in napoved jutrišnje (DECISIONS #62). Prikazani so samo svetovi z objavljeno pravljico in posnetkom.
- Testi: 226 unit; e2e web-*, landing, player in whatsapp zeleni. Na pravem telefonu še ni preizkušeno.

## STOP: večerna predloga je v kategoriji Marketing (27. 12. 2026)

- Oddana 26. 12. kot Utility; 27. 12. ob 18:56 stanje »čaka na odobritev · kategorija MARKETING«.
- Strošek na otroka na mesec (30 večerov, PRD): Utility 0,64 USD, Marketing 2,58 USD, torej okoli polovica naročnine 4,99 €.
- Verjeten razlog (Meta ga ne navede): napoved zgodbe in vabilo »Udobno se namestita in pritisnita spodnji gumb« delujeta prepričevalno. Utility mora biti brez promocije in vezan na uporabnikovo naročilo.
- Predlog (PRD, Motor dostave): rezervna predloga brez napovedi, z nevtralnim besedilom, nova oddaja. Če tudi ta pade v Marketing, go/no-go pred beto. Lastnik je predlog potrdil 27. 12.; `v2` je v kodi (DECISIONS #36), sledi oddaja.
- Dokler ni odobrene predloge, prava večerna dostava na testno številko ne uspe.

**WhatsApp v obe smeri deluje (27. 12., 18:57):** »Živjo Abrakadabrica« s pravega WhatsAppa → webhook → odgovor v 3 s, stanje `delivered`. Številka je že imela profil, zato je prišel odgovor za znane starše; pozdrav z gumbi na pravem WhatsAppu še ni preizkušen.

## Spletna aplikacija brez WhatsAppa ✅ (2026-12-28)

- `/app`: en tap do pravljice, ena na dan, večerno obvestilo Web Push, ikona na iPhonu, nastavitve, izbris (PRD »Spletna aplikacija brez WhatsAppa«, DECISIONS #45–46).
- Testi: 23 unit (`tests/unit/web.test.ts`), 2 za migracijo, 7 e2e (`tests/e2e/web-app.spec.ts`, `web-push.spec.ts`). Naročnina je v testu nadomeščena, obvestilo pa prejme in prikaže pravi `sw.js`.
- Zanesljivost obvestil pregledana 28. 12. (DECISIONS #48): poskusno obvestilo, samodejna obnova naročnine, ponovni poskusi.
- **Na produkciji od 28. 12. 2026** (PR 12), migracija `web_app` uveljavljena. Novih spremenljivk okolja ni, potreben je obstoječi `ABK_CHAT_SECRET`.
- Vklop na lastnikovem Androidu po ponovnih poskusih deluje (potrjeno 28. 12., DECISIONS #49).
- 29. 12.: ko izbrani svet nima nove pravljice, pride nova iz drugega sveta, ne ponovitev (DECISIONS #56).
- 29. 12.: »Povej naprej« deli splošno povezavo do `/app` (DECISIONS #58).
- 29. 12.: prekinjena pravljica se nadaljuje brez ponovnega nalaganja (DECISIONS #59, `tests/e2e/web-resume.spec.ts`). Na pravem telefonu še ni preizkušeno.
- 29. 12.: »Namesti aplikacijo« v nastavitvah (DECISIONS #61, `tests/e2e/web-install.spec.ts`). Pravo namestitveno okno na telefonu še ni preizkušeno.
- Nepreizkušeno: pravo obvestilo na iPhonu. V memory načinu se obvestila ne pošljejo (`FakePushClient`).

## Fake adapterji (manjkajoči ključi)

| Ključ | Stanje | Posledica |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | ✅ na Vercelu (Production) | pravi osnutki: planer/checker `claude-haiku-5-5`, pisec `claude-opus-5-5` z effort medium |
| `OPENAI_API_KEY` | ✅ na Vercelu (Production) | narek in zvočni komentarji z `whisper-1` (s pravim mikrofonom še nepreizkušeno) |
| `SUPABASE_SERVICE_ROLE_KEY` | ni potreben do faze 6 | Admin dela s svojo sejo, RLS dovoli samo e-mailom v `admin_users` (DECISIONS #5). |
| `NARRATORS` | ni podan | Pripovedovalce vpišeš v Nastavitvah. |

## Kaj moraš narediti ti (pred prvim preizkusom)

1. **Supabase → Authentication → URL Configuration:** Site URL `https://abrakadabrice.vercel.app`, med Redirect URLs dodaj `https://abrakadabrice.vercel.app/auth/callback` in `http://localhost:3000/auth/callback`. Brez tega povezava iz e-maila vodi na `localhost`.
2. **Vercel → abrakadabrice → Environment Variables:** dodaj `ANTHROPIC_API_KEY` in `OPENAI_API_KEY` (z mesečnim limitom porabe), nato Redeploy. Do takrat so osnutki in prepisi testni.
3. V adminu → Nastavitve vpiši pripovedovalce (npr. „Maja, Luka“).

Že nastavljeno: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable), `ADMIN_EMAILS`, `NEXT_PUBLIC_SITE_URL` na Vercelu; tvoj e-mail je v tabeli `admin_users`.

## Kako preizkusiš (pilotna epizoda)

1. Odpri `https://abrakadabrice.vercel.app/admin` (Vercel zahteva prijavo v tvoj Vercel račun, ker je vklopljena zaščita deploymentov).
2. Vpiši e-mail → odpri povezavo iz e-pošte → admin.
3. **Ustvari pravljico:** izberi svet (npr. Šepetajoči gozd) in vrsto „pilot (epizoda 1)“, dodaj ključne besede, okvirno zgodbo napiši ali tapni **Narekuj** → **Ustvari osnutek**.
4. **Pregled osnutka:** uredi odseke, dodaj komentarje (besedilne ali 🎙 zvočne), **AI: upoštevaj komentarje** ali **Prepiši odsek**; ob strani so varnostni pregled, verzije (klik = razlika) in strošek. Ko je dobro: **Odobri za snemanje**.
5. **Studio** (gumb „Odpri studio“, najbolje na računalniku z USB mikrofonom in slušalkami):
   - izberi mikrofon, klikni **Preizkus mikrofona** (10 s, predvaja obdelano na −16 LUFS);
   - **R** = snemaj (najprej 2 s tišine za šum ozadja, nato 3-2-1), **preslednica** = pavza/nadaljuj, **→** = naslednji odsek (snemanje teče naprej), **P** = popravi od stavka, **L** = poslušaj odsek, **Backspace** = ponovi cel odsek, **Home** = na začetek, **Esc** = končaj in poslušanje;
   - teleprompter: velikost 28–36 px, hitrost v besedah na minuto, samodejni pomik se med pavzo ustavi.
6. **Poslušanje in objava:** poslušaj odseke, izberi najboljši posnetek za vsak odsek, po potrebi **Ponovi odsek**, **Predogled celote**, izberi pripovedovalca in **Objavi v knjižnico**. Posnetek poslušaj na telefonu v otroški sobi (PLAN: mejnik po fazi 4).

## Faze 5–7 (del) — Družine, dostava, simuliran WhatsApp ✅ (2026-12-08)

Pred integracijo z Meto je celoten tok preizkusljiv brez WhatsAppa:

- **`/landing`** — spletna stran (najprej telefon): od 27. 12. brez vnosa številke, odpre pravi WhatsApp (gumb ali QR koda). Simulacija se prijavi na `/chat`.
- **`/chat`** — klepet v videzu WhatsAppa: gumbi, seznami (spodnji list), povezava »Poslušaj«, zvočna sporočila. Osvežuje se na 2,5 s.
- **Pogovorni avtomat** (`src/modules/families/engine.ts`) po PRD: pozdrav = privolitev (en tap), prva pravljica takoj (pilot), korak 4 (Druga tema / Druga ura); MENI z 10 vrsticami; ukazi STOP (vedno prednost), PAVZA, NADALJUJ, PRESKOČI, URA, MENI, ZVOK, POMOČ, ZAČNI, IZBRIŠI; »Začni: {svet}«; ime samo prek MENIja (brez imena »malček«); Dodaj otroka (do 3); ponovna privolitev po STOP; CENA, ZASEBNOST, KAJ JE TO.
- **Predvajalnik `/p/[žeton]`** — nočni način, ±15 s, drsnik, zatemnitev po 10 s, Media Session, nadaljevanje od shranjenega položaja, dogodki (odprto, predvajanje, 25/50/75 %, konec), ocena »Všeč nama je / Ni bilo prav« z razlogi; potekel ali izmišljen žeton → »Ta povezava je potekla« brez podatkov.
- **Motor dostave** (`src/modules/families/delivery.ts`) — dodelitev ob 15:30 (idempotentno), pošiljanje ob uri dostave z večerno predlogo (Poslušaj pravljico · Pošlji kot zvok · Druga tema), preverjanje pavze/STOP tik pred pošiljanjem, ne po 21:45, čas v Ljubljani (poletni/zimski čas preverjen). Runner `POST /api/internal/jobs/run` (Bearer `CRON_SECRET`).
- **Admin Družine** — seznam (zamaskirana številka, status, otroci, poslušanje), detajl (otroci s svetom in uro, dostave, privolitve, celoten pogovor, »Prikaži številko« v revizijsko sled, Ustavi). **Admin Dostava** — nocoj po urah, Dodeli, Pošlji zapadle, Simuliraj večer, **Simuliraj naslednji večer**.
- Testi: 16 unit (onboarding v 1 tapu, ≤ 4 sporočila, omejitve WhatsAppa, »Začni: {svet}«, Druga tema zamenja nocojšnjo, Druga ura < 4 h od jutri, PRESKOČI/PAVZA/NADALJUJ, ZVOK, Dodaj otroka, IZBRIŠI, ponovni ZAČNI, cel dan s 3 otroki in STOP 1 min prej, dvojni zagon brez podvajanja, ponovitev, DST); e2e: landing → klepet → prva pravljica → predvajalnik → Druga tema → MENI/ime → simuliran večer → Pošlji kot zvok → STOP; tuja številka v drugem brskalniku zavrnjena.

**Produkcija (8. 12., preverjeno v Chromu):** `SUPABASE_SERVICE_ROLE_KEY` nastavljen ✅, najmanjša zaloga = 1 ✅. Landing → /chat → privolitev → »Prva pravljica še nastaja« → Druga ura (20:00) → MENI → IZBRIŠI deluje; testna družina izbrisana. Popravek: po izbrani uri oz. po 21:45 besedila rečejo »jutri« namesto »nocoj« (test dodan).

**Produkcija (9. 12., celoten tok v Chromu):** naročilo s svetom brez epizod → otrok preide v svet z zalogo (DECISIONS #29) → prva pravljica takoj → predvajalnik predvaja (zvok 200, audio/mpeg, dogodka open/play zapisana) → ZVOK → Simuliraj naslednji večer (predloga s 3 gumbi, oznaka ponovitve) → STOP → IZBRIŠI (po popravku deluje tudi po STOP; vse vrstice družine izbrisane). Popravki: dodelitev je preskočila otroke v praznem svetu (»ni objavljenih epizod«), IZBRIŠI po STOP ni delal, »Nocošnja« → »Nocojšnja«, ura izven okna dobi razlog namesto »ne razumem«.

**Še odprto za lastnika:**
1. Objavi vsaj eno epizodo v svetu (pilot = številka 1), sicer prva pravljica pride »nocoj«.

**Faza 7 (vstop WhatsAppa) in ponovni poskusi (9. 12.):** `GET/POST /api/webhooks/whatsapp`: Meta preverjanje (`WHATSAPP_VERIFY_TOKEN`), podpis `X-Hub-Signature-256` (`WHATSAPP_APP_SECRET`, sicer 401; brez skrivnosti 503), razčlenitev besedila, gumbov, seznamov in gumbov predloge, idempotenca po wamid, nova številka → onboarding, stanja sporočil. `scripts/simulate-whatsapp.ts` pošlje podpisan testni webhook (`--text`, `--reply`, `--status`, `--id` za ponovitev, `--bad-signature`). Dostava: 3 ponovni poskusi (5/15/30 min), napaka in naslednji poskus v adminu Dostava. Testi: 78 unit, 12 e2e (nov: webhook GET/401/idempotenca/privolitev). Na produkciji webhook vrača 503, dokler ne vpišeš Meta skrivnosti (faza 9).

**Seznam testnih številk (9. 12.):** simuliran WhatsApp na /chat odprejo samo številke iz Nastavitve → Testne številke za simulacijo (DECISIONS #31). Dokler je seznam prazen, je odprto in Pregled opozarja. 2FA s SMS ni potreben: v fazi 9 številko preveri WhatsApp.

**UX pregled (9. 12.):** Pregled ima »Kaj zdaj« (prioritetni seznam korakov z enim gumbom: neuspele dostave → objava → pregled → snemanje → prazni svetovi → zaloga do bete → nocojšnja dostava), ploščice in svetovi vodijo naprej (+ Pravljica za svet). Stran pravljice: koraki Osnutek → Pregled → Snemanje → Objava → V knjižnici in »Naslednji korak« z gumbom; odobritev kljub opozorilu varnostnega pregleda zahteva potrditev. Klepet: gumbi pripeti pod sporočilo kot v WhatsAppu, starejši umirjeni, vrstica »Naslednja pravljica: nocoj/jutri ob …«, namig »npr. MENI«. Popravljen test migracij (PGlite nima pg_cron; nadomestki), ki je padel od uvedbe crona.

**Samodejna dostava (9. 12.):** `pg_cron` job `abk-delivery-runner` vsako minuto 13–21 UTC prek `pg_net` pokliče `/api/internal/jobs/run` (migracija `20261209120000_delivery_cron.sql`). URL in Bearer sta v Supabase Vault (`abk_runner_url`, `abk_cron_secret`); `CRON_SECRET` na Vercelu je ista vrednost (zamenjan 9. 12.). Preverjeno: odgovori 200 vsako minuto (`net._http_response`). Prva samodejna večerna dostava bo 10. 12., ker sta obe aktivni testni družini za 9. 12. že dobili pravljico. Zamenjava skrivnosti: nova vrednost v Vercel `CRON_SECRET` + `select vault.update_secret(id, ...)`, nato Redeploy.

**Pravo pošiljanje (26. 12.):** Cloud API odjemalec (besedilo, gumbi, seznam, povezava, predloga, zvok prek nalaganja v Meto), okno 24 ur, stanja iz webhooka → dostava, definicija in skripta za predlogo (`scripts/whatsapp-template.ts`). Pred go-live samo na `WHATSAPP_TEST_RECIPIENT` (DECISIONS #34). Testi: 89 unit, 12 e2e, vse proti lažnemu Graph API; s pravo Meto še nepreizkušeno.

**Meta (26. 12.):** portfelj, aplikacija in testna številka so ustvarjeni, javni ID-ji so v Vercelu. Stanje korakov je v `docs/META-SETUP.md`. Čaka lastnika: testni prejemnik, app secret, verify token in žeton za pošiljanje.

**Odprto:** webhook, oddaja predloge in preizkus s pravo Meto (faza 9).

**Meta (26. 12.):** webhook je v Meti potrjen in naročen na `messages`. Dodana oddaja in stanje večerne predloge v Nastavitvah ter stran `/zasebnost`. Testi: 92 unit, 12 e2e. Čaka: objava aplikacije pri Meti (potrebuje `/zasebnost` na produkciji), oddaja predloge, prvo pravo sporočilo. Besedilo zasebnosti še ni pravno pregledano.

**Prvi preizkus s pravim sporočilom (27. 12.):** sporočili z lastnikovega telefona sta bili dostavljeni Meti, na naš webhook pa ni prišel noben POST (Vercel: samo GET preverjanje). Verjeten vzrok: račun WhatsApp ni povezan z aplikacijo. Nastavitve zdaj pokažejo stanje povezave in jo vklopijo. Začasni žeton je potekel 26. 12. ob 23:00.

**Meni in poslušanje (27. 12.):** gumba »Poslušaj zdaj« in »☰ Meni« pod odgovori, današnja pravljica takoj na ukaz (večerna ta dan odpade, DECISIONS #38), povezava do zadnje pravljice v meniju, »Poslušaj spet« v predvajalniku predvaja, ukazi »/« in poslovni profil (DECISIONS #37). Testi: 107 unit, 12 e2e, proti lažnemu Graph API. Čaka: po objavi klikni Nastavitve → WhatsApp → »Uredi profil in ukaze«; s pravo Meto še nepreizkušeno (testna številka morda ne dovoli vseh sprememb). Ime namesto številke pride šele s pravo številko (META-SETUP F1–F2).

**Cel zaslon v predvajalniku (27. 12.):** samodejno ob prvem dotiku strani (Android, iPad), gumb povsod, na iPhonu razporeditev čez vidni del strani (DECISIONS #39). Testi: `tests/e2e/player-fullscreen.spec.ts`. Nepreizkušeno na pravih napravah in v vgrajenem brskalniku WhatsAppa.

**Varno snemanje (27. 12.):** odpravljenih osem napak iz UX pregleda, zaradi katerih je snemalec izgubil delo (DECISIONS #40, #41): posnetki po popravku besedila, ponovitev enega odseka, izpad omrežja in dvojniki, omejitev nareka, neshranjeno besedilo, drugi pilot, odhod med snemanjem. Testi: 112 unit, 24 e2e (nov `tests/e2e/recording-safety.spec.ts`), v memory načinu z umetnim zvokom; s pravim mikrofonom in Supabase nepreizkušeno. Opozorilo ob odhodu ne pokrije gumba Nazaj v brskalniku.

**Popravek od stavka in poslušanje v studiu (27. 12., DECISIONS #42):** P ali tap na stavek obreže posnetek do premora in snema naprej, L ali ▶ predvaja odsek, gumbi so odvisni od stanja, čas velja za odsek, zgornja vrstica ostane vidna. Testi: 116 unit, 26 e2e (nov `tests/e2e/studio-fix.spec.ts` z zvokom s premori). Umeten zvok, memory način; s pravim glasom in mikrofonom nepreizkušeno.

**Spletna stran odpre WhatsApp (27. 12.):** telefon dobi gumb, računalnik in tablica QR kodo, oba z napisanim pozdravom ali izbranim svetom (DECISIONS #43). Videz po `docs/design/Landing-*.dc.html`. Testi: `tests/e2e/landing.spec.ts`, `tests/unit/whatsapp-link.test.ts` (kodo prebere bralnik QR). Nepreizkušeno na pravem telefonu. Številka je Metina testna, zato drugi starši po pozdravu še ne dobijo odgovora; prava gre v `WHATSAPP_PUBLIC_NUMBER`.

**Studijski zvok (27. 12., DECISIONS #44):** predogled, objava in preizkus mikrofona odstranijo odmev in šum ter uravnajo glas, vse v brskalniku; predogled ima Prej in Potem, obdelavo lahko izklopiš, objavljeni pravljici lahko zamenjaš zvok (»Izboljšaj zvok«). Testi: 126 unit, 29 e2e. Preizkušeno na angleškem govoru v simulirani sobi, z lastnikovim glasom in mikrofonom še ne. Priprava 2,3 min zvoka je v testnem okolju trajala 44 s; prvič se prenese model (stisnjen ~13 MB).

**Studijski zvok, drugi model (28. 12., DECISIONS #50):** lastnik je v prvi različici še slišal šum in »tunel«. Nov model je na njegovem posnetku boljši od izvirnika in od prve različice; ocena na izsečku 18 s, ne poslušanje. Nadomeščen s tretjim modelom (#55).

**Studijski zvok, tretji model (28. 12., DECISIONS #55):** Sidon namesto `audiojs/restore`; lastnik ga je izbral po poslušanju cele pravljice. Obdelava teče na procesorju (približno 9 min na pravljico na lastnikovem računalniku), prvič prenese 300 MB. Značilke so preverjene proti `transformers`. E2E uporablja majhna modela enake oblike (`tests/fixtures/sidon-*.onnx`), zato pravega zvoka ne preverja.

**Popravki po UX pregledu staršev (28. 12., DECISIONS #51–54):** pogovor v WhatsAppu (privolitev, odjava, potek čakanja, ure, odzivi, dva otroka, nadaljevanje po premoru in STOP, odgovori po izpadu pošiljanja), spletna stran vodi v brskalnik do prave številke, prazni svetovi imajo »Kmalu«, potekla povezava odpre pravi WhatsApp, predvajalnik po napaki nadaljuje z enim dotikom in se spet zatemni. Testi: 220 unit, 42 e2e. Novi: `tests/unit/parent-flows.test.ts`, `tests/e2e/player.spec.ts`. Nepreizkušeno s pravo Meto in na pravem telefonu; `setUnsent` v Supabase načinu še ni tekel.

**QR koda za aplikacijo (28. 12.):** `/landing` ima brez prave številke na računalniku in tablici QR kodo do `/app`. Test jo prebere z bralnikom QR.

**Hitrost in animacije (29. 12., DECISIONS #60):** prehodi med zasloni, listi in zatemnitvijo na `/app`, drsnik brez skakanja, manj zaporednih branj baze (odprtje aplikacije 14 → 4, zvok 14 → 5, prvi zaslon 12 → 3; šteto v testu z umetno zakasnitvijo, ne na produkciji). `/landing` v mirovanju na vrhu porabi približno 80 % manj procesorja (Pixel 7 v emulaciji, 6× upočasnjen). Novi: `tests/e2e/web-smooth.spec.ts`. Nepreizkušeno na pravem telefonu.

## Meritev stroška AI (produkcija, 30. 11.)

| Osnutek | Pisec effort | Besede | Ocene checkerja | Strošek | Čas |
| --- | --- | --- | --- | --- | --- |
| Mila spet zasveti (Šepetajoči gozd) | high | 562 | 4/4/4/4 | 0,144 € | ~82 s |
| Iskrin prvi polet nad regratom (Zmajev dol) | medium | 527 | 4/4/4/4 | 0,084 € | ~57 s |

STOP prag je 0,15 € na osnutek; z effort medium je rezerve za ~1 popravek z AI. Golden skripta (5 osnutkov) še ni pognana.

## Faza 0 — Ogrodje ✅

- Next.js 15 App Router, TypeScript strict, pnpm, ESLint + Prettier, Vitest, Playwright; struktura po PRD v1 6.3 (`app/`, `src/modules`, `src/infrastructure`, `supabase/`).
- `src/config/env.ts` (zod): manjkajoči ključi samodejno vklopijo fake adapterje.
- CI: `.github/workflows/ci.yml` (lint, typecheck, test, e2e s ffmpeg). Vercel: `vercel.json` (regija `dub1`), deploy ob pushu na `main`.
- Izhod: `/api/health` na produkciji vrne 200.

## Faza 1 — Podatkovni model in varnost ✅

- Migracije `supabase/migrations/2026113012*.sql`: vse tabele PRD v2.1 + v1 (DECISIONS #7), enumi, indeksi, unikatni ključi (`parents.phone_e164`, `message_events.provider_message_id`, `jobs.idempotency_key`, `stories (child_id, delivery_date)`), `updated_at` triggerji.
- RLS na vseh tabelah (FORCE); dostop samo za `private.is_admin()`. Bucketa `episode-audio`, `takes` (+ `covers`), zasebna. `consent_texts` (wa-v2.3), `app_settings`, seed 3 svetov (migracija), izmišljene družine v `supabase/seed.sql` (samo lokalno).
- Uveljavljeno na `jnnmwfyebtfktqvwpron`; Supabase security advisors: 0 opozoril; anon prek REST prebere 0 vrstic in 0 datotek.
- Testi: `tests/unit/migrations.test.ts` (sveža baza na PGlite: tabele, RLS, anon/ne-admin brez dostopa, admin vidi vse, unikatni ključi, omejitve dolžin).

## Faza 2 — Admin osnova in Svetovi ✅

- Prijava z magic linkom (Supabase Auth), samo `ADMIN_EMAILS`; middleware varuje `/admin` in `/api/admin`; seja 12 h.
- Lupina po designu: Pregled · Ustvari pravljico · Pravljice · Studio · Družine (kmalu) · Dostava (kmalu) · Svetovi · Nastavitve.
- Svetovi: ime (≤ 24) in opis (≤ 72) s števcem, pravila za AI, okolje, ritual, junak, liki (dodaj/odstrani), kraji, prepovedano, pripovedovalci, naslovnica, stanje.
- Nastavitve: pripovedovalci, privzeta ura (18:00–21:30), hitrost teleprompterja, beta zastavice.
- E2E: prijava, zavrnitev tujega e-maila, urejanje sveta, predolgo ime, nastavitve.

## Faza 3 — Ustvarjanje pravljic ✅

- `LlmClient` (Anthropic, `claude-opus-5-5` pisec / `claude-haiku-5-5` planer in checker) + `FakeLlmClient`; `TranscriptionClient` (OpenAI `whisper-1`, `sl`) + fake. Prompti v `prompts/*.v1.md`.
- Cevovod: planer → pisec (6 odsekov) → deterministični pregledi (dolžina ±30 %, števke, znaki, angleške in prepovedane besede, naslov ≤ 40, napoved ≤ 120) → checker (viden, ne blokira). AI dobi povzetke zadnjih 5 objavljenih epizod sveta.
- Ustvari pravljico: svet, vrsta, ključne besede (čipi + predlogi iz sveta), okvirna zgodba z narekom (vstavi na mesto kazalca; zvok se ne shrani), opomba za AI, dolžina.
- Pregled osnutka: urejanje po odsekih (besede, čas branja), besedilni in zvočni komentarji (do 60 s, s prepisom), „AI: upoštevaj komentarje“ (samo komentirani odseki, komentarji razrešeni z verzijo), „Prepiši odsek“, „Ustvari znova …“, verzije z razliko, strošek AI in opozorilo nad 0,15 €, „Odobri za snemanje“ (zaklene); urejanje po odobritvi vrne v pregled in označi posnetke spremenjenih odsekov kot neaktualne.
- Testi: unit (pregledi, osnutek 6 odsekov in 450–650 besed, komentarji spremenijo samo komentirane odseke, prepis odseka, urejanje po odobritvi); e2e (narek z lažnim mikrofonom, zvočni komentar, verzija 2, odobritev, verzija 3 nazaj v pregled).
- `scripts/golden-drafts.ts`: 5 osnutkov s pravim ključem (≤ 15 klicev). **Še ni pognano** – čaka `ANTHROPIC_API_KEY`.

## Faza 4 — Studio in knjižnica ✅

- Studio (`/admin/studio/[id]`): getUserMedia + AudioWorklet (`public/worklets/recorder.js`), izbira mikrofona, merilnik, opozorilo pri prerezanem (vrh ≥ 0,99) ali pretihem signalu (> 3 s pod −45 dBFS), 2 s šuma ozadja, preizkus mikrofona (10 s, obdelano), teleprompter 28–36 px s samodejnim pomikom (110 besed/min, ustavi se med pavzo), odštevanje 3-2-1, bližnjice R / preslednica / → / Backspace / Home (s potrditvijo) / Esc.
- Vsak odsek: MP3 v brskalniku (lamejs, 128 kbps), takoj v IndexedDB, nato naložen v `takes`; ob ponovnem odprtju se nenaloženi odseki naložijo znova.
- Poslušanje in objava (`/objava`): izbira posnetka na odsek, ponovitev odseka, pripovedovalec, predogled; objava zlepi odseke (0,6 s / 1,2 s pred ritualom / 2 s na koncu), normalizira na −16 LUFS (BS.1770, z meritvijo po kodiranju), MP3 mono 64 kbps; številka epizode (pilot 1, navadne od 2, posebne brez).
- Knjižnica Pravljice: filtri po stanju in svetu, zaloga po svetovih (opozorilo pod 7), umik objavljene epizode (brez brisanja), predogled z `<audio>`.
- Testi: unit (LUFS, lepljenje, normalizacija, MP3, posnetki, stanja, številke, umik); e2e (6 odsekov z lažno napravo, pavza, zaprt zavihek ohrani odseke, ponovitev odseka, objava, predvajljiv MP3, ffmpeg: −16 ± 1 LUFS, mono, 64 kbps).

## Odprto in nepreverjeno

- **Supabase način ni pokrit z e2e** (e2e teče v memory načinu). Sheme, RLS in bucketi so preverjeni na pravi bazi, poti v `supabase-repo.ts` pa prvič tečejo ob tvoji prijavi. Če kaj ne dela, je napaka najverjetneje tam.
- Ročni sprejemni kriteriji (R): klik ali vrzel pri pavzi, narek 30 s v < 10 s, zaprt zavihek na pravi napravi, poslušanje na telefonu.
- Brisanje zvočnih komentarjev po 30 dneh: job pride s fazo 6 (runner). Zaloga trenutno = objavljene epizode (otrok še ni).
- Faze 5–9 še niso začete.
