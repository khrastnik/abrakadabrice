# Abrakadabrica – fazni načrt implementacije

2026-11-29 · @Klemen Hrastnik

## Povzetek

Agent lahko celoten MVP zgradi brez tvoje interakcije, razen dveh stvari, ki ju ne more nihče razen vas: Meta/WhatsApp račun z odobritvijo predloge in posnete pravljice. Zato je vrstni red tak: **najprej admin in vsebinska pot** (faze 0–4), da lahko čim prej začnete snemati, nato predvajalnik in motor dostave, **WhatsApp pa zadnji**, ko sta Meta in vsebina pripravljeni. Do faze 9 agent vse gradi proti „mock“ adapterjem.

**Vir resnice za vedenje in videz:** [Abrakadabrica – PRD v2 (podroben)](https://claude.ai/artifact/UQh28R3LQemj6h99siKNq2) in [UI/UX design](https://claude.ai/artifact/HXkHer31QeufR4RVoyxHGH). Kjer se ta načrt razlikuje od PRD v2 (vrstni red onboardinga, žeton predvajalnika, admin), velja PRD v2; agent oba dokumenta shrani v `docs/`.

Trije principi, ki omogočajo avtonomijo:

- **Adapterji z lažnimi implementacijami.** WhatsApp, AI, TTS in plačila imajo vmesnik + `fake` implementacijo. Vsaka faza je testirana lokalno, brez zunanjih računov.
- **Simulator WhatsApp webhookov.** Skripta pošilja podpisane Meta payloade na lokalni endpoint, zato agent onboarding testira end-to-end brez telefona.
- **Vsaka faza ima izhodni test.** Agent gre v naslednjo fazo šele, ko `pnpm test`, `pnpm typecheck`, `pnpm lint` in e2e scenarij faze prestanejo. Rezultat zapiše v `PROGRESS.md`.

Obseg: 10 faz (0–9), od praznega repozitorija do produkcije na Vercelu z dnevno dostavo. Stripe je zadnja, izklopljena podfaza (feature flag), kot predvideva PRD.

## Kaj moraš pripraviti ti

Pred zagonom agenta potrebuješ račune in ključe spodaj. Vse vrednosti vpišeš v `.env.local` v korenu repozitorija (ne commita se); agent jih sam prenese v Vercel. Meta začni takoj, ker je edini korak z čakanjem na tretjo osebo.

| # | Storitev | Kaj narediti | Kaj daš agentu | Kdaj |
|---|---|---|---|---|
| 1 | GitHub | Zasebni repo [khrastnik/abrakadabrice](https://github.com/khrastnik/abrakadabrice) (že ustvarjen) | — | Opravljeno |
| 2 | Supabase | Projekt v regiji West EU / Irska (eu-west-1). Free plan za beto (2 aktivna projekta, 1 GB storage, brez backupov); Pro, ko gre v javno | `SUPABASE_PROJECT_REF`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD`, `SUPABASE_ACCESS_TOKEN` | Projekt `jnnmwfyebtfktqvwpron` ustvarjen; ključe vpiši v `.env.local` (glej `.env.example`) |
| 3 | Vercel | Projekt, povezan z GitHub repojem, regija funkcij `dub1` (Dublin, ob Supabase bazi). Hobby za brezplačno beto; Pro, ko začneš zaračunavati (Hobby je samo za nekomercialno rabo) | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Projekt `abrakadabrice` v teamu `khrastniks-projects` ustvarjen; `VERCEL_PROJECT_ID` in token v `.env.local` |
| 4 | Domena | `abrakadabrica.si` (ali drugo) kupljena, DNS na Vercel | Ime domene | Pred fazo 8 (javne strani) |
| 5 | Meta Business | Business Portfolio na svoje ime, brez verifikacije (limit 250 prejemnikov na dan). Verifikacija šele, ko imaš s.p. ali d.o.o. | — | **Takoj** |
| 6 | Meta app + WhatsApp | Developer app tipa Business, dodan WhatsApp produkt. Najprej testna številka + tvoja številka kot testni prejemnik | `WHATSAPP_APP_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WABA_ID`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN` (izmisliš si ga), `WHATSAPP_TEST_RECIPIENT` | **Takoj** |
| 7 | WhatsApp produkcija | Prava številka (ne sme biti že na WhatsAppu), display name (odobritev šele po verifikaciji), plačilno sredstvo v WhatsApp Managerju, System User s trajnim tokenom (`whatsapp_business_messaging`, `whatsapp_business_management`) | `WHATSAPP_ACCESS_TOKEN` (trajni), produkcijski `WHATSAPP_PHONE_NUMBER_ID`, številka za `wa.me` | Pred fazo 9 |
| 8 | AI za osnutke | Anthropic API ključ z mesečnim limitom porabe (npr. 30 €) | `ANTHROPIC_API_KEY` | Pred fazo 3 |
| 9 | Prepis govora | OpenAI API ključ za Whisper (podpira slovenščino), za narek ideje in zvočne komentarje; mesečni limit porabe | `OPENAI_API_KEY` | Pred fazo 3 |
| 10 | Sentry | Projekt tipa Next.js | `SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Pred fazo 8 |
| 11 | PostHog | Projekt na EU gostovanju | `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | Pred fazo 5 (dogodki predvajalnika) |
| 12 | Admin | E-mail za prijavo v admin in imena pripovedovalcev (prikazana v predvajalniku) | `ADMIN_EMAILS`, `NARRATORS` | Pred fazo 2 |
| 13 | Podjetje | Naziv, naslov, matična/davčna, kontaktni e-mail (za politiko zasebnosti in pogoje) | Besedilo v `docs/company.md` | Pred fazo 8 |
| 14 | Stripe | Kasneje, samo test ključi | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Faza 9b, opcijsko |
| 15 | Snemalna oprema | USB mikrofon, slušalke, tiha soba z mehkimi površinami; preizkus v studiu, ki ga agent zgradi v fazi 4 | — | Pred koncem faze 4 |
| 16 | Vsebina za beto | 3 svetovi × 14 posnetih epizod (okoli 3,5 ure zvoka) + 3 posebne epizode na svet; ilustracije naslovnic 3 svetov | Posnetke objaviš v studiu, naslovnice naložiš v Svetovih | Začne se po fazi 4, končano pred fazo 9 |

**Največja tvoja naloga je vsebina (vrstica 16).** Ker pravljice snemate sami (PRD v2.1), agent zgradi orodja, ne more pa namesto vas pregledati in posneti 42 epizod. Snemati lahko začnete takoj po fazi 4, ko je studio gotov, torej dolgo preden je WhatsApp pripravljen. Računaj okoli 20 minut na epizodo (pregled osnutka in snemanje), skupaj približno 14 ur dela pred beto. Med beto morate snemati hitreje, kot otroci napredujejo: pri treh svetovih to pomeni do tri nove epizode na dan.

Agent **ne more** namesto tebe: verificirati podjetja pri Meti, kupiti številke ali domene, vnesti plačilnih sredstev, potrditi pogojev uporabe storitev in narediti pravnega pregleda politike zasebnosti. Agent **lahko** sam: ustvari tabele, buckete in cron v Supabase, nastavi Vercel env in deploy, prijavi webhook in odda WhatsApp predlogo v odobritev prek Graph API.

Ker imaš v Claudu povezana Supabase in Vercel, lahko projekta ustvarim tudi jaz iz tega klepeta — račun, plačilni plan in ključe pa potrdiš ti.

## Fazni načrt

Faze 0–8 tečejo avtonomno proti mock adapterjem; faza 9 preklopi na prave storitve in ima dvoje vrat: kategorijo Meta predloge in dovolj posnetih epizod. Vsaka faza se konča z zelenimi testi in vnosom v `PROGRESS.md`.

*[Diagram: faze 0–9 · admin in vsebina najprej · Meta in snemanje vzporedno · vrata pred go-live – glej dokument]*

Agent v pasu dela brez tebe. Meto urejaš od danes, snemanje začnete po fazi 4; obe poti se z agentom srečata pri vratih pred fazo 9.

### Faza 0 — Ogrodje in infrastruktura

- Next.js 14+ App Router, TypeScript strict, pnpm, ESLint, Prettier, Vitest, Playwright.
- Struktura map po PRD 6.3 (`app/`, `src/modules/*`, `src/infrastructure/*`, `supabase/`).
- `src/config/env.ts` z zod validacijo; manjkajoči ključi zunanjih storitev samodejno vklopijo fake adapter.
- `CLAUDE.md`, `PROGRESS.md`, GitHub Actions CI (lint, typecheck, test, build).
- `supabase link`, `vercel link`, prvi preview deploy prazne strani.

**Izhod:** CI zelen, preview URL vrne 200.

### Faza 1 — Podatkovni model in varnost

- Migracije za vse tabele iz PRD 6.4 in v2.1 (`episodes`, `episode_inputs`, `episode_versions`, `episode_comments`, `recording_takes`, `child_progress`) + enumi statusov, indeksi, `updated_at` triggerji. Polja za starost in spol ostanejo neobvezna (v2.2 jih ne sprašuje).
- Unikatni ključi proti podvajanju: `parents.phone_e164`, `message_events.provider_message_id`, `jobs.idempotency_key`, dostava (`child_id`, datum).
- RLS vklopljen na vseh tabelah, „deny all“ za anon/authenticated; dostop samo strežniško s service role, admin prek posebne preverbe.
- Zasebna bucketa `episode-audio` (objavljeni posnetki) in `takes` (odseki, narek, zvočni komentarji); različica besedila privolitve v `consent_texts`.
- Generirani TS tipi, repository vmesniki + Supabase implementacije, `seed.sql` s 3 svetovi (predloge, liki, pravila za AI, ritual) in nekaj izmišljenimi družinami za razvoj.

**Izhod:** migracije gredo čez na sveži lokalni bazi in na oddaljeni; test potrdi, da anon ne prebere ničesar; Supabase advisors brez varnostnih napak.

### Faza 2 — Admin osnova in Svetovi

- Supabase Auth (magic link), dostop samo za `ADMIN_EMAILS`, zaščitni middleware na `/admin`.
- Admin lupina po designu: navigacija Pregled · Ustvari pravljico · Pravljice · Studio · Družine · Dostava · Svetovi · Nastavitve (prazne strani označene „kmalu“).
- Svetovi: ime (≤ 24) in opis (≤ 72) za WhatsApp, pravila za AI, liki, ritual, pripovedovalci, naslovnica (nalaganje slike), stanje „v pripravi / v onboardingu“.
- Nastavitve: pripovedovalci (`NARRATORS`), privzeta ura 19:30, beta zastavice.

**Izhod:** Playwright test prijave, zavrnitve tujega e-maila in urejanja sveta s seed podatki.

### Faza 3 — Ustvarjanje pravljic: AI osnutki in pregled

- Vmesnika `LlmClient` (Anthropic) in `TranscriptionClient` (Whisper) + fake implementaciji; prompti verzionirani v `prompts/*.v1.md`.
- Stran Ustvari pravljico: svet, vrsta, ključne besede (čipi), okvirna zgodba z gumbom za narek (MediaRecorder → nalaganje → prepis → vstavljanje na mesto kazalca), opomba za AI.
- Cevovod: planer → pisec (6 odsekov, 450–650 besed) → deterministični pregledi → checker (rezultat viden, ne blokira). AI dobi povzetke zadnjih 5 epizod sveta.
- Stran Pregled osnutka: urejanje po odsekih, komentarji besedilni in zvočni (s prepisom), „AI: upoštevaj komentarje“ prepiše samo komentirane odseke, „Prepiši odsek“, verzije z razliko, „Odobri za snemanje“ zaklene besedilo.
- Zvok nareka in komentarjev se izbriše po 30 dneh.

**Izhod:** testi s fake modeloma; „golden“ skripta s pravim ključem ustvari 5 osnutkov za 3 svetove; test potrdi, da „upoštevaj komentarje“ spremeni samo komentirane odseke; urejanje po odobritvi vrne osnutek v pregled.

### Faza 4 — Studio za snemanje in knjižnica

- Studio: getUserMedia + AudioWorklet, izbira mikrofona, merilnik glasnosti z opozorilom pri prerezanem ali pretihem signalu, 2 s tišine za šum ozadja, gumb „Preizkus mikrofona“ (posname 10 s in jih predvaja obdelane).
- Teleprompter (28–36 px) s trenutnim odsekom, samodejni pomik pri 110 besedah na minuto (nastavljivo), ki se med pavzo ustavi; odštevanje 3-2-1.
- Kontrole in bližnjice: Snemaj (R), Pavza/Nadaljuj (preslednica), Naslednji odsek (→), Ponovi odsek (Backspace), Na začetek (Home, s potrditvijo), Stop (Esc).
- Posnetek po odsekih (`recording_takes`): MP3 se kodira v brskalniku (WASM), vsak odsek se takoj shrani v IndexedDB in naloži v Storage.
- Poslušanje, izbira posnetka na odsek, ponovitev posameznega odseka, pripovedovalec, Objavi: lepljenje s premori 0,6 s / 1,2 s pred ritualom + 2 s na koncu, normalizacija na −16 LUFS, MP3 mono 64 kbps, status `published`.
- Knjižnica (Pravljice): seznam epizod s filtri po stanju in svetu, umik objavljene epizode (brez brisanja), zaloga po svetovih.
- Interni predogled objavljene epizode v adminu (navaden `<audio>`), da lahko poslušaš takoj.

**Izhod:** Playwright v Chromu z lažno napravo (`--use-fake-device-for-media-stream`) posname 6 odsekov, ponovi enega in objavi predvajljiv MP3; zaprt zavihek med snemanjem ohrani že posnete odseke; test loudnessa objavljene datoteke (−16 LUFS ± 1).

**Mejnik – začnete snemati.** Najprej posnemite 2–3 pilotne epizode (epizoda 1 vsakega sveta) in jih poslušajte na telefonu v otroški sobi. Šele ko zvok zadovolji, nadaljujte s preostalimi; agent med tem nadaljuje s fazo 5.

### Faza 5 — Predvajalnik

- `/p/[žeton]`: nočni način po designu, en gumb, podpisan URL do MP3, Media Session (zaklenjen zaslon), pripovedovalec in svet v podnaslovu, ime otroka samo v glavi.
- Žeton 30 dni, en na dostavo; v adminu gumb „Odpri kot starš“ ustvari testni žeton za katerokoli objavljeno epizodo.
- Dogodki: odprto, predvajanje, 25/50/75 %, do konca; ocena 👍/👎 z razlogi (Predolgo, Zvok, Strašljivo, Drugo) in prostim besedilom.
- Stanja: potekla povezava, brez povezave, napaka nalaganja.

**Izhod:** Playwright na mobilnem viewportu: predvajanje, zaklenjen zaslon (Media Session API), ocena se zapiše; Lighthouse ≥ 90 za performance in dostopnost.

### Faza 6 — Motor dostave (brez WhatsAppa)

- SQL funkcija `claim_jobs` (FOR UPDATE SKIP LOCKED), sprostitev zaklenjenih po izteku, eksponentni backoff, `max_attempts`.
- `POST /api/internal/jobs/run` zaščiten s `CRON_SECRET`, dela največ ~50 s na klic; Supabase pg_cron + pg_net vsako minuto pokliče runner.
- Dnevna dodelitev ob 15:30: vsak aktiven otrok dobi naslednjo objavljeno epizodo svojega sveta (`child_progress`); ko zaloge zmanjka, ponovitev najbolje ocenjene; preskoči pavzirane, SKIP, potekle triale, preklicane privolitve. Zamenjava sveta zamenja še neposlano dodelitev.
- `send_story_template` ob uri dostave (ključ `send:{child}:{datum}`) skozi `FakeWhatsAppClient` v tabelo `outbox`; retry do 3× v 60 min; nočni `cleanup_expired_tokens`.
- Admin Pregled (zaloga po svetovih, opozorilo pod 7, nocoj po urah), Družine in detajl družine, Dostava — na seed in simuliranih družinah. Ročno dodajanje testne družine v adminu.
- Vsi časi v Europe/Ljubljana.

**Izhod:** integracijski test celega dne z lažno uro (3 otroci, 1 pavziran, 1 STOP) → točno eno sporočilo v `outbox` na veljavnega otroka; dvojni zagon runnerja brez duplikatov; testa prehoda na poletni in zimski čas; test, da zamenjava sveta zamenja nocojšnjo dodelitev.

### Faza 7 — WhatsApp onboarding in ukazi (proti mocku)

- Vmesnik `WhatsAppClient` (text, gumbi, seznam, CTA URL, predloga) + `FakeWhatsAppClient`, ki piše v `outbox`.
- `GET /api/webhooks/whatsapp` (verifikacija), `POST` s preverjanjem `X-Hub-Signature-256`, zapis v `message_events`, takojšnji 200 in job `process_whatsapp_webhook`.
- Onboarding po PRD v2.2 (en tap): pozdrav in privolitev z gumbom »Da, začni« → takoj prva pravljica (pilot) → korak 4: gumba Druga tema in Druga ura (brez vprašanja za ime; ime samo v MENIju). Prepoznava `Začni: {svet}`; privzeti svet = največ poslušanj v 14 dneh, ura 19:30. Druga tema deluje tudi iz večerne predloge, MENI ima Druga ura, Druga tema, Ime otroka, Dodaj otroka.
- `consent_logs` z verzijo besedila, časom in virom; aktivacija 7-dnevnega triala.
- Razčlenjevalnik ukazov (STOP, PAVZA, NADALJUJ, PRESKOČI, URA, MENI, ZVOK, POMOČ, IZBRIŠI), neobčutljiv na velike črke in šumnike; STOP ima vedno prednost.
- Skripta `scripts/simulate-whatsapp.ts` za podpisane testne payloade; admin stran „Simulator“ prikaže pogovor iz `outbox` kot telefon.

**Izhod:** e2e scenariji: en tap do prve pravljice, »Začni: {svet}«, ime samo prek MENIja, Druga tema iz večerne predloge (zamenja še neposlano epizodo), dodaj otroka, STOP pred privolitvijo, isti webhook dvakrat → en učinek, napačen podpis → 401.

### Faza 8 — Monitoring, GDPR, javne strani

- Admin: job queue z retry, WhatsApp napake, stroški AI na osnutek in WhatsApp na dostavo.
- Sentry, strukturirani logi brez vsebine sporočil, PostHog dogodki (privolitev, dostava, odprt predvajalnik, poslušano do konca).
- Izbris starša z vsemi podatki in datotekami, izvoz podatkov v JSON, roki hrambe zvoka.
- Javne strani: predstavitvena (z gumbi svetov `Začni: {svet}`), `/privacy`, `/terms` (osnutki, označeni za pravni pregled), besedila za starše brez omembe AI (pri pravnem pregledu preveri, ali je razkritje potrebno).

**Izhod:** e2e admin tokov; test izbrisa potrdi, da ne ostane nobena vrstica ali datoteka.

### Faza 9 — Produkcija in Meta go-live

- Preklop adapterjev na prave storitve, produkcijski deploy, domena.
- Prijava webhooka in oddaja predloge `abrakadabrica_pravljica_v1` (sl, gumb z URL `{{1}}` = žeton; hitra odgovora Pošlji kot zvok in Druga tema) prek Graph API; spremljanje statusa.
- **Vrata 1 – predloga:** če Meta predlogo zavrne ali jo uvrsti v Marketing, se agent ustavi in napiše poročilo s stroškom na naročnika.
- **Vrata 2 – vsebina:** v knjižnici je vsaj 14 objavljenih epizod v vsakem od 3 svetov; agent preveri in sicer počaka.
- Meritev stroška AI na osnutek in prepisa v `COSTS.md`; testna dostava na tvojo številko.
- Opcijsko 9b: Stripe (trial → 4,99 €), za feature flagom, izklopljeno.

**Izhod:** pravljica prispe na tvoj telefon ob nastavljeni uri. Edini ročni korak: ti pošlješ ZAČNI s svojega telefona in opraviš sprejemni test.

## Kako zagnati avtonomno izvedbo

Agent teče v Claude Code nad repozitorijem in sam napreduje skozi faze; ti posreduješ samo ob vratih v fazi 8.

1. Uredi vse iz tabele zgoraj in ustvari `.env.local`. Priporočam dva Supabase projekta: `abrakadabrica-dev` (za teste agenta) in `abrakadabrica-prod`.
2. V repo daj PRD kot `docs/PRD.md` in ta načrt kot `docs/PLAN.md`.
3. Zaženi Claude Code v oblaku (claude.ai/code) ali lokalno v izoliranem devcontainerju, z dovoljenji, ki ne zahtevajo potrditve vsakega ukaza. Env spremenljivke nastavi v okolju seje.
4. Prvi prompt:

```
Preberi docs/PRD.md in docs/PLAN.md. Implementiraj fazo za fazo, od 0 do 9, brez vprašanj.
Za vsako fazo: napiši teste najprej, implementiraj, zaženi lint/typecheck/test/e2e,
popravi, commitaj po vsaki nalogi, zapiši rezultat v PROGRESS.md in nadaljuj.
Kjer ključ manjka, uporabi fake adapter in to zabeleži. Upoštevaj pravila v CLAUDE.md.
Ustavi se samo ob STOP pogojih iz CLAUDE.md.
```

Pravila, ki jih agent v fazi 0 zapiše v `CLAUDE.md`:

- Ena faza naenkrat; naslednja šele, ko je izhodni pogoj zelen.
- Nikoli ne commitaj skrivnosti; `.env*` je v `.gitignore`.
- Pravi WhatsApp klici samo na `WHATSAPP_TEST_RECIPIENT`, dokler faza 9 ne prestane vrat.
- Pravi AI in prepisni klici samo v „golden“ in kalibracijskih skriptah, največ 20 na zagon.
- Na `prod` bazi samo migracije, nikoli brisanja ali `reset`.
- Vse odločitve, ki niso v PRD, zabeleži v `docs/DECISIONS.md`.

**STOP pogoji** (agent se ustavi in ti piše v `PROGRESS.md`):

- Meta predloga je zavrnjena ali uvrščena v Marketing.
- Isti test pade po 3 sistematičnih poskusih popravka.
- Faza 9 potrebuje ključ ali dejanje, ki ga lahko daš samo ti (številka, plačilo, verifikacija).
- Strošek AI na osnutek presega 0,15 € (privzeti prag, spremeni po želji).

## Luknje v PRD in moje privzete odločitve

Da agent ne bi obstal, sem spodnja odprta vprašanja zaprl s privzetimi odločitvami. Vsako lahko spremeniš pred zagonom; agent jih bo prepisal v `docs/DECISIONS.md`.

| Vprašanje | Privzeta odločitev |
|---|---|
| Vrstni red: PRD začne z Meto, ti pa želiš brez interakcije | Meto ureš ti vzporedno; agent gradi proti mockom, vrata so v fazi 9 |
| RLS „za starša“, čeprav se starši nikjer ne prijavijo | Deny-all RLS, ves dostop strežniško; admin prek Supabase Auth |
| WhatsApp dovoli največ 3 gumbe, večkratne izbire ne podpira | v2.2: onboarding brez seznamov (en tap); Druga tema in Druga ura sta gumba, izbira na seznamu do 10 vrstic |
| Gumb „2–3 leta“, ciljna starost pa 3–7 | Starosti v v2.2 ne sprašujemo; epizode so pisane za 3–7 let (PRD v2.2) |
| „Drugo“ pri uri dostave | Prosti vnos HH:MM, dovoljeno 18:00–21:30 |
| Več otrok = več plačanih predlog na večer | Ena predloga na otroka, beta omejitev 3 otroci; strošek viden v adminu |
| Ponovna prijava po STOP | Nov `START` sproži novo izrecno privolitev, star profil se ohrani |
| Veljavnost povezave do predvajalnika | 30 dni (PRD v2) |
| Hramba zvoka | Posnetki epizod ostanejo, dokler so objavljeni (en posnetek na epizodo, ne na otroka); narek in zvočni komentarji 30 dni |
| Konec triala brez Stripe | V beti se dostava ne ustavi (flag `BETA_IGNORE_TRIAL=true`) |
| Rezervna pravljica prekine kontinuiteto | Označena kot „posebna epizoda“, svet se ne posodobi |
| Kateri AI model | Anthropic: močnejši model za Writer, cenejši za Planner in Checker; imena modelov v env |
| Glas pravljic | Snemamo sami v studiu (PRD v2.1); TTS ni potreben |
| Prag stroška za STOP | 0,15 € AI stroška na osnutek (moja ocena, ne iz PRD) |

Pravni del (politika zasebnosti, pogoji, DPIA, pogodbe z obdelovalci) agent pripravi le kot osnutek; pred javnim zagonom ga mora pregledati pravnik.
