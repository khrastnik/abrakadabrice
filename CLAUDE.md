# Abrakadabrica – navodila za agenta

Abrakadabrica staršem otrok 3–7 let vsak večer po WhatsAppu pošlje novo, približno 5-minutno zvočno pravljico v slovenščini. Pravljice napišemo s pomočjo AI (interno orodje), pregledamo in **posnamemo sami**; epizode tvorijo knjižnico po svetovih.

## Viri resnice

- `docs/PRD.md` – v3: vedenje, besedila, stanje implementacije, podatkovni model, sprejemni kriteriji. **Ob razhajanju velja PRD.**
- `docs/PLAN.md` – faze 0–9, izhodni pogoji, kaj pripravi lastnik.
- `docs/DESIGN.md` + `docs/design/*.dc.html` – videz vseh zaslonov (WhatsApp, predvajalnik, spletna stran, admin).
- `docs/prototype/index.html` – klikljiv prototip vseh tokov; odpri v brskalniku za referenco vedenja.

- `docs/PRD-v1.md` – tehnični izvleček PRD v1 (stack, struktura map, osnovne tabele); velja samo, kjer PRD v3 molči.
- `docs/DECISIONS.md` – odločitve, ki jih PRD ne pokriva.
- `PROGRESS.md` – kje je razvoj ostal.

## Ukazi

- `pnpm dev` – lokalno; brez ključev teče z `ABK_BACKEND=memory` (prijava: e-mail iz `ADMIN_EMAILS`, `ABK_DEV_AUTH_SECRET` mora biti nastavljen).
- `pnpm lint` · `pnpm typecheck` · `pnpm test` (Vitest) · `pnpm e2e` (Playwright, sam zgradi in zažene strežnik v memory načinu).
- Migracije: `supabase/migrations/*.sql`; na oddaljeno bazo jih agent uveljavi prek Supabase MCP (`apply_migration`).

## Arhitektura

- `app/` – Next.js App Router (strani, API). `src/modules/*` – domenska logika (servisi, tipi, vmesniki repozitorijev). `src/infrastructure/*` – implementacije (supabase, memory, ai, transcription). Strani nikoli ne kličejo Supabase ali zunanjih API-jev neposredno, ampak prek `src/server/context.ts`.
- Vsaka zunanja storitev ima vmesnik + fake implementacijo; izbira je v `src/config/env.ts`.

## Vrstni red

Najprej admin in vsebinska pot (faze 0–4: ogrodje, baza, admin, osnutki, studio), nato predvajalnik (5), motor dostave (6), WhatsApp proti mocku (7), monitoring in GDPR (8), go-live (9). Ena faza naenkrat; naslednja šele, ko je izhodni pogoj zelen.

## Pravila

- Za vsako fazo: najprej testi, nato implementacija; `pnpm lint`, `pnpm typecheck`, `pnpm test` in e2e faze morajo biti zeleni. Rezultat zapiši v `PROGRESS.md`.
- Commit po vsaki zaključeni nalogi, sporočila v slovenščini ali angleščini, kratka in opisna.
- Nikoli ne commitaj skrivnosti; `.env*` je v `.gitignore`. Kjer ključ manjka, uporabi fake adapter in to zabeleži v `PROGRESS.md`.
- Pravi WhatsApp klici samo na `WHATSAPP_TEST_RECIPIENT`, dokler faza 9 ne prestane vrat.
- Pravi AI in prepisni klici samo v „golden“ in kalibracijskih skriptah, največ 20 na zagon.
- Na prod bazi samo migracije, nikoli brisanja ali `reset`.
- Vse odločitve, ki niso v PRD, zabeleži v `docs/DECISIONS.md`.
- Vsi časi v `Europe/Ljubljana`.

## Pravila izdelka, ki jih ne smeš prekršiti

- Onboarding je **en tap** (pozdrav = izrecna privolitev). Ne sprašuj imena, starosti ali interesov; ime otroka se doda samo v MENIju.
- V besedilih za starše (WhatsApp, spletna stran, predvajalnik) **ne omenjaj AI**.
- Posnetki ne vsebujejo imena otroka; ime je samo v večernem sporočilu in predvajalniku (brez imena: „malček“).
- WhatsApp omejitve: gumb ≤ 20 znakov (največ 3), vrstica seznama ≤ 24, opis ≤ 72, noga ≤ 60, seznam ≤ 10 vrstic.

## STOP pogoji (ustavi se in zapiši v `PROGRESS.md`)

- Meta predloga je zavrnjena ali uvrščena v Marketing.
- Isti test pade po 3 sistematičnih poskusih popravka.
- Faza 9 potrebuje ključ ali dejanje, ki ga lahko da samo lastnik (številka, plačilo, verifikacija).
- Strošek AI na osnutek presega 0,15 €.
