# Abrakadabrica – PRD v3

Stanje: 26. 12. 2026 · @Klemen Hrastnik

v3 združi PRD v2.0–2.3 (snemamo sami, onboarding v enem tapu, brez imena v onboardingu, brez omembe AI) in **dejansko stanje kode** na `main` (faze 0–7 in simuliran WhatsApp). Kjer se je med gradnjo kaj odločilo drugače, je tu zapisano tako, kot deluje. Podrobna utemeljitev odločitev je v `docs/DECISIONS.md`, potek dela v `PROGRESS.md`, koraki za Meto v `docs/META-SETUP.md`.

Oznake stanja: ✅ zgrajeno in testirano · 🟡 zgrajeno delno ali samo v simulaciji · ⏳ še ni zgrajeno.

## Povzetek

Abrakadabrica staršem otrok 3–7 let vsak večer po WhatsAppu pošlje novo, približno petminutno zvočno pravljico v slovenščini. Pravljice napišemo s pomočjo AI (interno orodje), jih pregledamo in **posnamemo sami** v studiu v brskalniku. Epizode tvorijo knjižnico vsakega sveta; vsi otroci sveta jih poslušajo po vrsti, vsak s svojim napredkom. Ime otroka je samo v večernem sporočilu in predvajalniku, nikoli v posnetku.

Ključne značilnosti:

- **Onboarding v enem tapu:** pozdrav je hkrati izrecna privolitev; prva pravljica pride takoj. Svet in ura (19:30) sta privzeta. Imena, starosti in interesov ne sprašujemo; ime otroka starš po želji doda v MENIju.
- **Druga tema in Druga ura** kadarkoli: v koraku po prvi pravljici, v vsakem večernem sporočilu (Druga tema) in v MENIju.
- **Večerna predloga** s tremi gumbi: Poslušaj pravljico (predvajalnik) · Pošlji kot zvok · Druga tema.
- **Nočni predvajalnik**, ki ne sveti v temni sobi.
- **Admin:** ideja s tipkanjem ali narekom → AI osnutek → pregled po odsekih s komentarji (tudi zvočnimi) → studio s teleprompterjem → knjižnica → samodejna večerna dostava.
- **Brez omembe AI** v vseh besedilih za starše (WhatsApp, spletna stran, predvajalnik).

## Stanje implementacije

| Področje | Stanje | Kje |
| --- | --- | --- |
| Faza 0 – ogrodje (Next.js, CI, Vercel `dub1`) | ✅ | `app/`, `.github/workflows/ci.yml`, `vercel.json` |
| Faza 1 – baza, RLS, bucketi, seed 3 svetov | ✅ | `supabase/migrations/*` |
| Faza 2 – admin prijava, lupina, Svetovi, Nastavitve | ✅ | `app/admin/*` |
| Faza 3 – Ustvari pravljico, narek, AI osnutek, pregled s komentarji, verzije | ✅ | `src/modules/episodes/*`, `prompts/*.v1.md` |
| Faza 4 – studio, poslušanje, objava, knjižnica | ✅ | `app/admin/studio/*`, `src/modules/audio/*` |
| Faza 5 – predvajalnik `/p/[žeton]` | ✅ | `app/p/[token]/*` |
| Faza 6 – motor dostave, ponovni poskusi, samodejni cron | ✅ | `src/modules/families/delivery.ts`, migracija `delivery_cron` |
| Faza 7 – pogovorni avtomat, webhook, simulator | ✅ | `src/modules/families/engine.ts`, `app/api/webhooks/whatsapp` |
| Simuliran WhatsApp (`/chat`) | 🟡 | nadomešča pravi WhatsApp do faze 9 |
| Pravi WhatsApp Cloud API odjemalec, okno 24 ur, predloga | 🟡 zgrajeno, s pravo Meto še nepreizkušeno | `src/infrastructure/whatsapp/*`, `scripts/whatsapp-template.ts` |
| Spletna aplikacija `/app` za starše brez WhatsAppa, obvestila Web Push | ✅ (na pravih telefonih še nepreizkušeno) | `app/app/*`, `src/modules/web/*` |
| Faza 8 – monitoring (Sentry, PostHog), izvoz in izbris po GDPR, pravne strani | ⏳ (zgrajena samo `/zasebnost`) | `app/zasebnost` |
| Faza 9 – Meta go-live | ⏳ | `docs/META-SETUP.md` |
| Plačila (Stripe, trial, naročnina) | ⏳ | po beti |

**Produkcija:** `https://abrakadabrice.vercel.app` (zaščita deploymentov Vercel je vklopljena). Supabase `jnnmwfyebtfktqvwpron` (eu-west-1, Irska). Samodejna dostava teče od 9. 12. prek Supabase `pg_cron`.

**Vsebina (26. 12.):** Zmajev dol 1 objavljena epizoda, Šepetajoči gozd 1 v delu, Zvezdni vlakec 0. Za beto potrebujemo 3 × 14 objavljenih epizod. V bazi je 5 testnih staršev, 4 otroci in 64 testnih dostav.

**Naslednji koraki:**

1. Posneti in objaviti pilotne epizode (epizoda 1) vseh treh svetov, nato zalogo do 14 na svet.
2. Meta: račun, aplikacija, testna številka, webhook, predloga `abrakadabrica_pravljica_v2` (po `docs/META-SETUP.md`).
3. Pravi Cloud API odjemalec (pošiljanje, okno 24 ur, zvok, stanja v dostavo) proti lažnemu Graph API.
4. Faza 8: Sentry, PostHog, izvoz podatkov, izbris z datotekami, nočno brisanje zvočnih komentarjev, pravne strani, domena.

## Uporabnik in večerni trenutek

Uporabnik je utrujen starš, ki ima ob 19:30 v eni roki telefon, v drugi pižamo; vsak dotik več je razlog, da odneha.

**Persona — Maja, 34, mama Zale (5) in Tima (3).** Dela do 17h, večerja ob 18:30, kopanje, nato posteljica. Vsak večer bere isto knjigo, ker ni energije za izbiranje. Ima WhatsApp, ne želi nove aplikacije ali gesla. Skrbi jo, kaj otrok posluša in kam gredo podatki.

**Naloge, ki jih starš „najame“ Abrakadabrico:**

1. Ko je večer kaotičen, želim pravljico brez iskanja, da otrok hitreje zaspi.
2. Ko otrok pravi „še eno“, želim nekaj novega, a znanega (isti liki).
3. Ko nimam energije za branje, želim, da pravljica pripoveduje namesto mene, a da sem jaz tisti, ki jo prižge.

**Načela UX (veljajo za vse zaslone in sporočila):**

| Načelo | Kaj pomeni v praksi |
| --- | --- |
| En dotik do pravljice | Iz večernega sporočila do zvoka je en dotik; predvajalnik se odpre pripravljen. |
| Gumbi namesto tipkanja | Onboarding je en tap; prosto besedilo samo za ime v MENIju in uro „Druga ura (napišeš)“. |
| Večerno temno | Predvajalnik je temen, brez bele površine, brez animacij, ki bi otroka zbudile. |
| Starš ima nadzor | Vsako sporočilo pove, kako ustaviti; STOP deluje vedno in takoj. |
| Mirno, toplo, kratko | Sporočila do 400 znakov, največ en emoji v besedilu, nikoli kličajev v nizu. |
| Brez presenečenj | Nikoli več kot eno nenapovedano sporočilo na dan; nikoli trgovskih sporočil. |
| Zasebnost je vidna | Pri privolitvi povezava do politike zasebnosti; ime otroka neobvezno. |
| Brez omembe AI | Starš sliši: „pravljice posnamemo sami“; uporaba AI pri pisanju je interno orodje. |

**Ton glasu:** Abrakadabrica je prijazna čarovnica, ki govori staršu (ne otroku), v drugi osebi ednine („ti“), v ženskem spolu („sem dodala“, „nisem razumela“), topla in jedrnata. Nikoli otročji govor do starša, nikoli prodajni slog.

## Arhitektura

| Sloj | Izbira | Opomba |
| --- | --- | --- |
| Splet, API, admin | Next.js 15.5 App Router, React 19, TypeScript strict, Tailwind 4 | `app/` v korenu, logika v `src/` |
| Gostovanje | Vercel, regija funkcij `dub1` (Dublin, ob bazi) | Hobby za beto; Pro ob zaračunavanju |
| Baza in datoteke | Supabase Postgres + Storage, `eu-west-1` | en projekt za dev in prod |
| Razporejanje | Supabase `pg_cron` + `pg_net` kliče runner vsako minuto 13:00–21:59 UTC | skrivnosti v Supabase Vault |
| AI osnutki | Anthropic: pisec `claude-opus-5-5` (effort medium), planer in checker `claude-haiku-5-5` | modeli v env |
| Prepis govora | OpenAI `whisper-1`, jezik `sl` | narek in zvočni komentarji |
| Zvok | zajem in kodiranje v brskalniku (AudioWorklet, `@breezystack/lamejs`) | Vercel funkcije nimajo ffmpeg |
| Messaging | WhatsApp Cloud API (⏳), do takrat simulacija | isti vmesnik `WhatsAppClient` |
| Monitoring, analitika | Sentry, PostHog EU (⏳ faza 8) | brez piškotkov |

**Načela kode:**

- Strani nikoli ne kličejo Supabase ali zunanjih API-jev neposredno, ampak prek `src/server/context.ts`. Domena je v `src/modules/*`, implementacije v `src/infrastructure/*`.
- Vsaka zunanja storitev ima vmesnik in fake implementacijo; izbira je v `src/config/env.ts` (zod). Manjkajoč ključ samodejno vklopi fake.
- `ABK_BACKEND=memory` požene celoten sistem v pomnilniku (e2e, lokalni razvoj brez ključev); prijava v admin s podpisanim piškotkom.
- Admin dostopa do baze s svojo sejo, RLS dovoli vse samo e-mailom iz `admin_users` (`private.is_admin()`). Javne poti (landing, klepet, predvajalnik, runner, webhook) uporabljajo `SUPABASE_SERVICE_ROLE_KEY`; brez njega vrnejo 503 z razlago.
- Vsi časi v `Europe/Ljubljana`.

**Poti:**

| Pot | Namen |
| --- | --- |
| `/` | preusmeri na `/landing` |
| `/landing` | spletna stran: do prave številke gumb v brskalnik (`/app`), nato na telefonu gumb v WhatsApp, na računalniku in tablici QR koda |
| `/chat` | simuliran WhatsApp (videz WhatsAppa, osvežitev na 2,5 s) |
| `/p/[žeton]` | predvajalnik |
| `/admin/*` | admin (magic link, samo `ADMIN_EMAILS`) |
| `POST /api/internal/jobs/run` | runner dostave (Bearer `CRON_SECRET`) |
| `GET/POST /api/webhooks/whatsapp` | Meta webhook (verify token, podpis `X-Hub-Signature-256`) |
| `/api/health` | preverjanje delovanja |

## Celotna pot uporabnika

Od prvega sporočila do prve pravljice je en tap in nekaj sekund; nato se ponavlja isti večerni krog, ki ga starš kadarkoli prilagodi ali ustavi.

1. Oglas, QR ali spletna stran → WhatsApp s pripravljenim pozdravom (ali `Začni: {svet}`).
2. Pozdrav z gumbom **Da, začni ✨** (tap = privolitev).
3. Takoj prva pravljica (pilotna epizoda sveta) z gumbom Poslušaj.
4. Sporočilo z gumboma **Druga tema · Druga ura** (odgovor ni potreben).
5. Vsak večer ob uri: predloga → predvajalnik ali zvok v WhatsAppu → ocena.
6. Kadarkoli: MENI, PAVZA, PRESKOČI, STOP, IZBRIŠI.

Dokler WhatsApp ni povezan, isto pot omogoča **simulacija**: vpis številke na `/chat`. Simuliran klepet odprejo samo številke s seznama Nastavitve → Testne številke za simulacijo (prazen seznam = odprto, Pregled pa opozarja).

## WhatsApp onboarding: skripta ✅

Onboarding ima **en sam tap**: prvo sporočilo je predstavitev in izrecna privolitev hkrati. Takoj po tapu pride prva pravljica. Besedila spodaj so končna in so v `src/modules/whatsapp/copy.ts`; `{svet}`, `{ura}` in `{ime}` so spremenljivke. Verzija besedila privolitve: `wa-v2.4`.

**Vstop.** Vsi kanali vodijo na `wa.me/<številka>?text=Živjo Abrakadabrica ✨`. Vsako prvo sporočilo neznane številke začne onboarding (razen STOP). ZAČNI in START delujeta vedno. Privolitev je samo gumb ali sporočilo »da« oziroma »ja« brez drugega besedila; »ok« in 👍 znova pokažeta gumb.

**Vstop s svetom.** Gumb posameznega sveta odpre WhatsApp z besedilom `Začni: {svet}`. Tak svet postane izbran in ga pozdrav omeni; neznano ime sveta se prezre.

**Privzeti svet** je objavljen svet z najmanj `min_world_stock` objavljenimi epizodami (Nastavitve, privzeto 14) in največ poslušanji v zadnjih 14 dneh. Če otrokov svet nima nobene objavljene epizode (naročil se je pred prvo objavo ali izbral prazen svet), ob prvi pravljici in pri dnevni dodelitvi preide v svet z zalogo; napredek v starem svetu ostane.

**Omejitve, ki jih skripta spoštuje** (preverja jih test nad vsemi nizi): gumb z odgovorom največ 3 na sporočilo in 20 znakov; seznam največ 10 vrstic, naslov vrstice 24 znakov, opis 72, gumb seznama 20; noga 60 znakov.

| # | Tip | Besedilo | Gumbi / vrstice | Shranimo |
| --- | --- | --- | --- | --- |
| 1 | Gumbi (pozdrav je privolitev) | Živjo! ✨ Sem Abrakadabrica. Vsak večer ob {ura} ti pošljem novo 5-minutno zvočno pravljico\[ iz sveta »{svet}«\], posneto z živim glasom. Temo in uro lahko kadarkoli spremeniš. Podatki: {naslov strani}/zasebnost. Noga: Ustaviš z besedo STOP | Da, začni ✨ · Kako deluje? | starš (status `onboarding`), vir, svet iz `Začni: {svet}` |
| 1b | Gumbi | Vsak večer dobiš povezavo do nove 5-minutne pravljice, ki jo posnamemo sami. Poslušaš jo v brskalniku ali kot zvok v WhatsAppu, brez aplikacije in gesla. | Da, začni ✨ | — |
| 2 | Tap »Da, začni« | Brez sporočila: tap je izrecna privolitev. | — | `consent_logs` (besedilo, verzija, čas, ID sporočila); otrok brez imena, privzeti svet, ura 19:30 |
| 3 | CTA URL (takoj) | 🌙 Tvoja prva pravljica: »{naslov}« {napoved} Raje poslušaš v WhatsAppu? Napiši ZVOK. | Poslušaj | dostava pilotne epizode |
| 3b | Besedilo (ni objavljene epizode) | Prva pravljica še nastaja. Pošljem ti jo nocoj (ali jutri) ob {ura}. | — | — |
| 4 | Gumbi | Naslednja pravljica pride {nocoj ali jutri} ob {ura}. Potem vsak večer ob isti uri, iz sveta »{svet}«. Želiš drugo temo ali uro? Tapni spodaj. Vse ostalo, tudi ime otroka za večerni pozdrav, najdeš v MENIju. | Druga tema · Druga ura · ☰ Meni | — |
| 5 | Seznam „Izberi temo“ | Zdaj: »{svet}«. Izberi drug svet pravljic: | svetovi z zalogo ≥ `min_world_stock` | svet; napredek se začne pri epizodi 1 |
| 5b | Besedilo | Odlično ✓ Naslednja pravljica ob {ura} bo že iz sveta »{svet}«. | — | — |
| 6 | Seznam „Izberi uro“ | Zdaj prihaja ob {ura}. Izberi novo uro. | 18:30 · 19:00 · 19:15 · 19:30 · 19:45 · 20:00 · 20:15 · 20:30 · 21:00 · Druga ura (napišeš) | ura; velja že nocoj, če nocojšnja še ni poslana in nova ura še ni mimo, sicer od jutri |
| 6b | Besedilo | Velja ✓ Od nocoj (ali od jutri) prihajajo pravljice ob {ura}. | — | — |
| 7 | Besedilo (samo MENI → Ime otroka) | Napiši ime ali vzdevek otroka. → Hvala! Zvečer: »Lahko noč, {ime}! 🌙 …« | — | ime (1–20 črk) |

**Pravila skripte:**

- Gumba Druga tema in Druga ura delujeta vedno, ne samo v koraku 4. Sprememba sveta zamenja nocojšnjo epizodo, če še ni poslana.
- Prosto besedilo se nikoli ne shrani kot ime, razen v koraku MENI → Ime otroka. Brez imena se večerno sporočilo začne z „Lahko noč, malček!“.
- „Dodaj otroka“ (MENI) doda otroka s privzetim svetom in isto uro kot prvi otrok ter zanj pošlje korak 4. Otroci brez imen se v izbiri „Za koga?“ prikažejo kot „Otrok 1“, „Otrok 2“. Beta omejitev: 3 otroci.
- Po izbrani uri ali po 21:45 besedila rečejo „jutri“ namesto „nocoj“.
- Prva pravljica zasede današnji dan (dostava je unikatna po otroku in datumu), zato večerna pride šele naslednji dan.
- Srečna pot pošlje največ 4 sporočila (pozdrav, prva pravljica, korak 4, po potrebi potrditev); vsako je plačljivo.
- ⏳ Opomnik po 3 urah brez tapa in izbris nedokončanega profila po 30 dneh še nista zgrajena.

## Stanja pogovora in robni primeri ✅

Pogovor je eksplicitni avtomat stanj v `conversation_state` (stanje, trenutni otrok, verzija koraka, števec napak, kontekst). Vsako dohodno sporočilo najprej preveri globalne ukaze (STOP ima vedno prednost), nato ga obdela trenutno stanje. Stanje se shrani po vsakem koraku.

**Pravila obdelave:**

- Webhook se obdela sinhrono (< 1 s, Meta čaka do ~20 s), brez vrste opravil.
- Vsak dogodek se deduplicira po `wamid` (unikaten `message_events.provider_message_id`); ponovljen dogodek ne sproži ničesar.
- ID gumba vsebuje korak in verzijo (npr. `consent:v1:yes`); dotik starega gumba ne spremeni podatkov.
- Stanja sporočil (sent, delivered, read, failed) iz webhooka se zapišejo na sporočilo; povezava stanja na dostavo pride s pravim odjemalcem (⏳).

| Primer | Vedenje |
| --- | --- |
| Starš tipka namesto dotika gumba | Prepoznamo prosti vnos („da“ ali „ja“ → privolitev, „19.30“ → ura); sicer „Tega nisem razumela 🙂 Prosim, izberi eno od možnosti.“ in isti korak znova. |
| 3 nerazumljeni odgovori zapored | „Napiši POMOČ, če se je kaj zataknilo.“ |
| Glasovno sporočilo, slika, nalepka | Kratka razlaga, da razumemo samo besedilo in gumbe; vsebine ne shranimo. |
| Vprašanje (CENA, ZASEBNOST, KAJ JE TO) | Kratek odgovor, nato isti korak znova. |
| Ura izven 18:00–21:30 | „Ob {ura} pravljic ne pošiljam. Izberi uro med 18:00 in 21:30, npr. 19.40.“ |
| Neprimerno ime (kletvica, URL, številke) | „To ime ne bo delovalo v pravljici. Poskusi z drugim ali napiši MENI za preklic.“ |
| STOP med onboardingom ali kadarkoli | Takojšnja odjava, potrditev. |
| Beseda za odjavo v vprašanju ali daljšem stavku (»Kako deluje odjava?«) | Razlaga in gumbi Odjavi me · Premor · Meni; odjave še ni. |
| Čakanje na ime, uro ali mnenje | Velja 30 minut. Ukaz ali »prekliči« ga prekine. |
| Ukaz sredi stavka (»zvok ne dela«) | Shrani se kot mnenje, ne sproži ukaza. |
| »Kdaj pride pravljica?« | Dan in ura naslednje pravljice ali konec premora. |
| Odziv ❤️ na sporočilo | Shrani se kot mnenje, brez odgovora. |
| Pošiljanje odgovora ne uspe | Odgovor se shrani in odda ob Metini ponovitvi webhooka; po eni uri se zavrže, pravljica pa se vrne večerni dostavi. |
| Ponovni ZAČNI po STOP | „Najdem tvoje prejšnje nastavitve za {ime}. Ali želiš, da ti z njimi spet vsak večer pošiljam pravljice?“ · Da, nadaljuj · Začniva znova; tap je nova izrecna privolitev. |
| IZBRIŠI po STOP | Deluje; izbriše vse vrstice družine. |
| Dostava ne uspe 3-krat zapored | Status `unreachable`, dostava se ustavi, admin vidi razlog (⏳ s pravim odjemalcem). |
| Tuja številka | Dovoljena; ure veljajo po času v Ljubljani, kar pove POMOČ. |
| Dva starša za istega otroka | Vsak ima svoj profil; združevanje ni v MVP. |

## Dnevno sporočilo s pravljico ✅ (simulacija)

Vsak večer ob izbrani uri gre ena predloga na otroka. Predlogo vedno pošljemo kot predlogo, tudi ko je 24-urno okno odprto, ker je od 1. 10. 2026 cena enaka.

**Predloga `abrakadabrica_pravljica_v2`** (jezik `sl`, zahtevana kategorija Utility):

| Del | Vsebina | Omejitev |
| --- | --- | --- |
| Telo | Lahko noč, {{1}}! 🌙 Naročena pravljica za danes je pripravljena: »{{2}}«. Odpreš jo s spodnjim gumbom. | 2 spremenljivki |
| Noga | Ustavi: STOP · Nastavitve: MENI | 60 znakov |
| Gumb 1 (URL) | Poslušaj pravljico → `https://<domena>/p/{{1}}` | spremenljivka samo na koncu URL-ja |
| Gumb 2 (hitri odgovor) | Pošlji kot zvok | najprej URL, nato hitri odgovori |
| Gumb 3 (hitri odgovor) | Druga tema | odpre seznam svetov; deluje tudi več dni pozneje |

Spremenljivke: `{{1}}` ime (brez imena „malček“), `{{2}}` naslov (≤ 40 znakov, pri ponovitvi z dodatkom „(ponovitev)“). Napoved zgodbe je samo v sporočilu s prvo pravljico. Gumb nosi žeton predvajalnika. Do domene je osnova URL-ja `https://abrakadabrice.vercel.app`.

**Primer ob 19:30:**

> Lahko noč, Zala! 🌙 Naročena pravljica za danes je pripravljena: »Lisička Zvezdana in izgubljena lučka«. Odpreš jo s spodnjim gumbom.
>
> Ustavi: STOP · Nastavitve: MENI
>
> \[Poslušaj pravljico\] \[Pošlji kot zvok\] \[Druga tema\]

**„Pošlji kot zvok“** (ali ZVOK): pošlje MP3 kot navadno zvočno sporočilo (ne glasovno). Gumb pošlje pravljico, pod katero stoji; ZVOK zadnjo, pri več otrocih najprej vpraša »Za koga?«. MP3 je mono 64 kbps, okoli 2,4 MB.

**Motor dostave** (`src/modules/families/delivery.ts`):

- **Dodelitev ob 15:30** (idempotentno): vsak aktiven otrok dobi naslednjo objavljeno epizodo svojega sveta (`child_progress`). Ko zaloge zmanjka, dobi ponovitev z oznako; dokler ni ocen, je ponovitev prva epizoda sveta.
- **Pošiljanje ob uri dostave**; pavza, PRESKOČI, STOP in privolitev se preverijo tik pred pošiljanjem. Nikoli po 21:45.
- **Ponovni poskusi** po 5, 15 in 30 minutah (3 v 60 min), nikoli po 21:45. Stanje `failed` z `next_attempt_at`; brez njega je napaka končna.
- **Runner** `POST /api/internal/jobs/run` (Bearer `CRON_SECRET`) kliče `pg_cron` job `abk-delivery-runner` vsako minuto 13:00–21:59 UTC (pokrije 15:30–21:45 po Ljubljani pozimi in poleti). URL in skrivnost sta v Supabase Vault (`abk_runner_url`, `abk_cron_secret`). Zgodovina klicev: `net._http_response`, `cron.job_run_details`.
- Zamenjava skrivnosti: nova vrednost v Vercel `CRON_SECRET` + `vault.update_secret`, nato Redeploy.
- ⏳ Prvo predlogo (`v1`, z napovedjo) je Meta uvrstila v Marketing. `v2` je rezervna predloga brez napovedi; če tudi ta ne gre skozi, se projekt ustavi pred beto (go/no-go).

## Meni in ukazi ✅

Beseda MENI (omenjena v nogi vsake predloge) odpre seznam „Odpri meni“ s telesom „Kaj želiš urediti?“. Če ima starš več otrok, vsaka akcija, vezana na otroka, najprej vpraša „Za koga?“.

| Vrstica (24 zn.) | Opis (72 zn.) | Kaj se zgodi |
| --- | --- | --- |
| Preskoči nocoj | Nocoj ne pošljem pravljice | „Nocoj bo tiho. Jutri spet ob {ura}.“ |
| Premor | Ustavim pravljice za nekaj dni | 3 dni · 7 dni · Do preklica; ob izteku se pravljice same nadaljujejo |
| Druga ura | Zdaj: {ura} | seznam ur (korak 6) |
| Druga tema | Izberi drug svet pravljic | seznam svetov (korak 5); napredek v starem svetu ostane |
| Ime otroka | Za pozdrav v večernem sporočilu | 1–20 črk; potrditev s primerom pozdrava |
| Dodaj otroka | Pravljice za še enega otroka | privzeti svet in ista ura; korak 4 |
| Kako nam gre? | Povej, kaj ti je všeč in kaj ne | prosto besedilo → `feedback`, zahvala |
| Pomoč in kontakt | Pogosta vprašanja in e-pošta | kratek odgovor + e-pošta iz `src/config/contact.ts` |
| Odjava | Ustavim vsa sporočila | kot STOP |
| Izbriši podatke | Trajno izbrišem profil in pravljice | Da, izbriši vse · Prekliči |

**Meni in poslušanje sta vedno na dosegu.** WhatsApp pripetega menija nima, zato ima vsak odgovor aktivnemu staršu gumba **Poslušaj zdaj** in **☰ Meni** (izjeme: vprašanja, na katera starš odpiše, izbire in prva pravljica). **Ena pravljica na dan:** Poslušaj zdaj pošlje današnjo takoj, zato je ob uri dostave ne pošljemo še enkrat; če takojšnje pošiljanje spodleti, pride ob običajni uri. Povezava do zadnje pravljice je v meniju in v odgovoru, ko je današnja že poslana, in sicer kar v besedilu, ker WhatsApp gumba s povezavo ne dovoli skupaj z drugimi gumbi. Ob vpisu »/« WhatsApp pokaže seznam ukazov. Ukaze, sliko, opis in spletni strani vpiše admin: Nastavitve → WhatsApp → Uredi profil in ukaze.

**Bližnjice v prostem besedilu** (neobčutljivo na velike črke in šumnike):

| Ukaz | Sinonimi | Vedenje |
| --- | --- | --- |
| STOP | ODJAVA, ODJAVI, NEHAJ, NE POŠILJAJ | Takoj: „Odjava je potrjena. Ne bom ti več pošiljala pravljic. Če si premisliš, napiši ZAČNI.“ Prekliče načrtovane dostave. |
| PAVZA | PAUSE, PREMOR | kot Premor |
| NADALJUJ | RESUME | konča premor |
| PRESKOČI | SKIP | kot Preskoči nocoj |
| URA | — | kot Druga ura |
| MENI | NASTAVITVE, MENU | odpre meni |
| ZVOK | — | MP3 zadnje pravljice |
| POSLUŠAJ | — | današnja pravljica takoj (tudi gumb Poslušaj zdaj); večerna ta dan odpade. Če je današnja že poslana, povezava do nje |
| samo pozdrav (Živjo, Dober dan …) | — | „Živjo, lepo, da si tu!“ in ponudba današnje pravljice (Poslušaj zdaj); če je že poslana, povezava do nje. Pozdrav pravljice ne porabi in ni povratna informacija |
| POMOČ | HELP, POMAGAJ | pomoč |
| ZAČNI | START | onboarding ali ponovna prijava |
| IZBRIŠI | — | kot Izbriši podatke |
| CENA, ZASEBNOST, KAJ JE TO | — | kratek odgovor |

Vsako drugo prosto sporočilo aktivnega starša dobi „Hvala za sporočilo! 🌙 Preberemo prav vsako.“ z gumboma Poslušaj zdaj · ☰ Meni in se shrani kot povratna informacija (brez odgovora AI).

## Življenjski cikel

Starš ima en status računa, vsak otrok pa svoj urnik dostave; dostava teče samo, ko sta oba aktivna in velja privolitev.

| Status starša | Pomen | Dostava |
| --- | --- | --- |
| `onboarding` | Začel, še ni privolil | Ne |
| `trial` | 7 dni od privolitve | Da |
| `beta` | Zaprta beta, brez plačila | Da |
| `active` | Plačljiva naročnina (⏳ Stripe) | Da |
| `past_due` | Plačilo ni uspelo, 3 dni milosti (⏳) | Da, nato `paused` |
| `paused` | Premor do datuma ali do preklica | Ne |
| `stopped` | STOP; privolitev preklicana | Ne |
| `unreachable` | 3 neuspele dostave zapored | Ne |
| `deleted` | Podatki izbrisani | Ne |

V beti pošiljamo samo večerno predlogo. Po beti (⏳): `trial_konec_v1` 6. dan 10 minut po pravljici (edini dan z dvema sporočiloma) in `placilo_ni_uspelo_v1`; naročnina 4,99 € na mesec prek Stripe Checkout.

**Izbris:** IZBRIŠI ali admin izbriše starša, otroke, dostave, žetone, dogodke in pogovor ✅. ⏳ Brisanje pripadajočih datotek, izvoz podatkov v JSON in anonimen zapis „privolitev preklicana“ s hashem številke (faza 8).

## Pravljični svet

Kakovost produkta je kontinuiteta: vsak svet ima like, ki se jih otrok spominja, vsaka pravljica pa je razumljiva sama zase, ker otrok kakšen večer zamudi.

**Svet** (`world_templates`, admin Svetovi ✅):

| Polje | Omejitev / namen |
| --- | --- |
| Ime | ≤ 24 znakov (vrstica seznama v WhatsAppu) |
| Opis | ≤ 72 znakov (opis vrstice) |
| Pravila za AI, okolje, ton | besedilo za pisca |
| Junak in liki | JSON seznam {ime, vrsta, lastnost} |
| Kraji | seznam |
| Ritual za lahko noč | nespremenljiv konec vsake epizode |
| Prepovedani elementi | seznam |
| Pripovedovalci | iz seznama v Nastavitvah |
| Naslovnica | zasebni bucket `covers` (PNG/JPEG/WebP, ≤ 5 MB) |
| Stanje | `draft` (v pripravi) · `onboarding` (v onboardingu) · `archived` |

Seed svetovi: **Šepetajoči gozd** (lisička Zvezdana), **Zmajev dol** (zmajček Iskra), **Zvezdni vlakec**.

⏳ **Kanon in odprte niti** (zaklenjena dejstva, povzemalnik po objavi) še niso zgrajeni; AI danes dobi povzetke zadnjih 5 objavljenih epizod sveta.

### Struktura epizode

- **6 odsekov** s ključi `uvod`, `tezava`, `poskusi`, `resitev`, `umiritev`, `ritual` (Uvod · Težava · Poskusi · Rešitev · Umiritev · Ritual).
- **Dolžina:** okoli 5 minut, 450–650 besed pri 110 besedah na minuto umirjenega branja. En niz epizod na svet za 3–7 let (pisan za 4–5 let).
- **Tedenski lok** (cilj): epizoda 1 postavi majhen cilj, 2–6 so samostojne pustolovščine, 7 ga sklene.
- **Energija pada:** zadnja četrtina ima krajše stavke, počasnejši tempo, nobenega novega zapleta.
- **Otrok v zgodbi:** posnetki so skupni vsem otrokom sveta, zato otrok ni lik z imenom; pripovedovalec poslušalca nagovori brez imena.

### Slovenščina (preverja checker)

- Knjižna, naravna slovenščina; brez angleških besed in kalkov.
- Pravilna dvojina in sklanjanje imen likov.
- Števila z besedami, brez okrajšav in znakov (%, &, …), ker jih pripovedovalec bere na glas.
- Navednice „…“, dialog z jasno navedbo govorca.

### Vsebinska pravila

| Ni dovoljeno nikoli | Dovoljeno nežno, z razrešitvijo |
| --- | --- |
| Nasilje, poškodbe, smrt, bolezen, pošasti, ki preganjajo | Nežni strah (tema, nevihta), ki ga lik premaga |
| Posnemljiva nevarnost: ogenj, samostojen odhod ponoči, skrivanje pred starši, pogovor z neznanci, plezanje, stvari v usta | Majhna nerodnost, ki se konča s smehom |
| Izguba ali zapuščanje staršev | Kratka ločitev prijateljev, ki se hitro srečata |
| Blagovne znamke, resnične osebe, religija, politika | Prazniki kot letni čas brez verske vsebine |
| Stereotipi o spolu, posmeh telesu, sarkazem | Različni liki, ki si pomagajo |

## Ustvarjanje in snemanje pravljic ✅

Pravljice napiše AI po naši ideji, posnamemo pa jih sami. Epizoda ima stanja: osnutek → v pregledu → odobreno → snemanje → posneto → objavljeno → umaknjeno.

### 1. Ustvari pravljico

| Polje | Vsebina |
| --- | --- |
| Svet | določi like, pravila in ritual |
| Vrsta | pilot (epizoda 1; samo, če ga svet še nima) · navadna · posebna (rezerva, brez številke); spremenljiva do objave |
| Ključne besede | čipi + predlogi iz sveta |
| Okvirna zgodba | polje z gumbom **Narekuj**; prepis se vstavi na mesto kazalca |
| Opomba za AI, dolžina | neobvezno |

**Narek:** MediaRecorder → OpenAI `whisper-1` (`sl`) → prepis. Zvok nareka se ne shrani. Omejitev je 2 minuti; ob njej se posneto samodejno prepiše.

**Cevovod** (`src/modules/episodes/pipeline.ts`, prompti `prompts/*.v1.md`):

1. **Planer** (`claude-haiku-5-5`): naslov (≤ 40), napoved (≤ 120), namen 6 odsekov.
2. **Pisec** (`claude-opus-5-5`, effort medium): besedilo 6 odsekov; kontekst so pravila sveta in povzetki zadnjih 5 objavljenih epizod.
3. **Deterministični pregledi:** dolžina ±30 %, števke, znaki, angleške in prepovedane besede, dolžina naslova in napovedi.
4. **Checker** (`claude-haiku-5-5`): ocene 1–5 in opozorila; viden v pregledu, ne blokira.

Strošek se beleži v `ai_usage` po korakih (EUR po fiksnem tečaju 0,92). Izmerjeno na produkciji: **0,084 €** na osnutek (effort medium, ~57 s); pri effort high 0,144 €. STOP prag je 0,15 € na osnutek.

### 2. Pregled osnutka

- Urejanje po odsekih (število besed, čas branja); polja se raztegnejo na celo besedilo.
- **Komentarji** na odsek: besedilni ali zvočni (do 60 s, s prepisom; ob omejitvi se shrani samodejno). Zvočni komentarji so v `takes/voice/…`.
- **AI: upoštevaj komentarje** prepiše samo komentirane odseke in jih razreši z novo verzijo.
- **Prepiši odsek**, **Ustvari znova**, **Zavrzi osnutek** (stanje umaknjeno; zavržen pilot sprosti številko 1).
- **Verzije** z razliko po besedah (rdeče izbrisano, zeleno dodano).
- Varnostni pregled in strošek ob strani; opozorilo nad 0,15 €.
- **Odobri za snemanje** zaklene besedilo; odobritev kljub opozorilu checkerja zahteva potrditev. Urejanje po odobritvi vrne v pregled in označi posnetke spremenjenih odsekov kot neaktualne; posnetki nespremenjenih odsekov veljajo naprej.
- Neshranjeno besedilo: dejanja AI ga najprej shranijo, odhod s strani vpraša.
- Stran pravljice kaže korake Osnutek → Pregled → Snemanje → Objava → V knjižnici in gumb za naslednji korak.

### 3. Studio za snemanje (`/admin/studio/[id]`)

| Gumb | Bližnjica | Kaj naredi |
| --- | --- | --- |
| Snemaj | R | 2 s tišine za šum ozadja, odštevanje 3-2-1, snemanje odseka |
| Pavza / Nadaljuj | preslednica | ustavi snemanje in pomik besedila |
| Naslednji odsek | → | zaključi posnetek odseka in premakne teleprompter (snemanje teče naprej; če naslednji odsek že ima posnetek, se ustavi) |
| Popravi | P ali tap na prebrani stavek | ustavi snemanje, najde zadnji premor (ali začetek tapnjenega stavka), predvaja 3 s pred rezom; »Še malo nazaj« (P), »Nadaljuj od tu« (preslednica: 3-2-1, nato posname čez), »Prekliči popravek« (Esc) |
| Poslušaj odsek | L | predvaja izbrani posnetek odseka kar v studiu (tudi ▶ ob odseku) |
| Ponovi cel odsek | Backspace | začne odsek znova; poskus, dolg vsaj 5 s, ostane kot dodaten posnetek |
| Na začetek | Home | po potrditvi začne pri 1. odseku |
| Končaj / Poslušanje in objava | Esc | konča sejo in odpre poslušanje |

Gumbi so odvisni od stanja: med snemanjem so vidni samo tisti za snemanje. Čas v vrstici zgoraj velja za trenutni odsek (predvideni čas = besede / hitrost). Vrstica s stanjem in merilnikom ostane vidna.

- **Teleprompter** 28–36 px, samodejni pomik pri 110 besedah na minuto (nastavljivo v Nastavitvah), ustavi se med pavzo.
- **Zajem:** `getUserMedia` + AudioWorklet (`public/worklets/recorder.js`), izbira mikrofona, merilnik glasnosti.
- **Opozorila:** prerezan signal (vrh ≥ 0,99), pretih (> 3 s pod −45 dBFS), utišan mikrofon (Windows/strojno; tišina se ne shrani), čakanje na dovoljenje za mikrofon z navodilom.
- **Preizkus mikrofona:** 10 s, predvaja s studijskim zvokom, kot bo ob objavi (−16 LUFS).
- **Kakovost posnetka:** za vsak posnetek vrh, šum v premorih, govor in razmerje govor/šum. Čist = šum ≤ −62 dB in S/Š ≥ 40 dB; slab = šum > −56 dB ali S/Š < 34 dB.
- **Shranjevanje:** vsak odsek se kodira v MP3 mono 128 kbps (`@breezystack/lamejs`), takoj shrani v IndexedDB in naloži v bucket `takes` (`takes/{epizoda}/{odsek}/{n}.mp3`). Nalaganje teče eno za drugim; ob izpadu studio pove, da je posnetek varen, in poskuša znova (tudi s strani za objavo). Odhod med snemanjem vpraša.

### 4. Poslušanje in objava (`/admin/studio/[id]/objava`)

- Poslušanje odsekov, izbira najboljšega posnetka za vsak odsek, Ponovi odsek, Predogled celote, pripovedovalec.
- **Studijski zvok** (privzeto vklopljen, v brskalniku): model za obnovo govora Sidon glas sestavi na novo brez šuma in odmeva prostora, nato se izenači glasnost stavkov. Priprava pravljice traja približno 10 minut in preživi osvežitev strani. »Predogled celote« pokaže Prej in Potem. Izvirni posnetki ostanejo nespremenjeni, zato se obdelava lahko ponovi ali izklopi.
- **Objavljena pravljica:** »Izboljšaj zvok« odpre isto stran; »Zamenjaj zvok v knjižnici« zamenja samo zvok, številka in datum objave ostaneta.
- **Objavi v knjižnico** (v brskalniku): studijski zvok (ali samo filter 80 Hz), lepljenje (0,6 s med odseki, 1,2 s pred ritualom, 2 s na koncu), normalizacija na −16 LUFS (ITU-R BS.1770), mehki omejevalnik −1 dBFS, MP3 mono 64 kbps. Po kodiranju se glasnost izmeri znova in popravi (do 3-krat, odstopanje ≤ 0,4 LU). Datoteka gre v `episode-audio/{svet}/{epizoda}.mp3`.
- **Številke epizod:** pilot je vedno 1, navadne dobijo naslednjo prosto številko od 2 naprej, posebne številke nimajo.

### 5. Knjižnica (Pravljice)

- Filtri po stanju in svetu, števec za pregled v navigaciji, predogled z `<audio>`, umik objavljene epizode (brez brisanja).
- **Zaloga** sveta = objavljene epizode pred najbolj oddaljenim otrokom; opozorilo pod 7.
- **Za beto:** 3 svetovi × 14 epizod = 42 posnetkov (okoli 3,5 ure zvoka). Posnetek se shrani enkrat na epizodo, zato 1 GB Supabase Free zadošča za približno 400 epizod.
- ⏳ Rezerva: najmanj 3 posebne epizode na svet za konec zaloge.

## Predvajalnik ✅

Ena temna mobilna stran `/p/{žeton}`, ki se odpre iz WhatsAppa in v enem dotiku začne pripovedovati.

**Postavitev:** logotip (luna), naslovnica sveta, naslov in podnaslov (ime otroka · svet · trajanje · pripoveduje {pripovedovalec}), velik gumb predvajaj/pavza z −15 s in +15 s, drsnik s časom, zatemnitev zaslona po 10 s predvajanja (dotik jo odstrani, po 10 s brez dotika se vrne; po koncu zaslon ostane temen), pod pregibom „Poslušaj spet“ (zadnjih 6 pravljic otroka, dotik jih predvaja: `/p/{žeton}?s={dostava}`).

| Stanje | Kaj vidi starš |
| --- | --- |
| Pripravljeno | če je shranjen položaj: „Nadaljuj od 2:14“ |
| Konec | „Lahko noč, {ime} 🌙“ in „Všeč nama je“ · „Ni bilo prav“; pri drugi: Prestrašljivo, Predolgo, Dolgočasno, Zvok, Glas, Drugo + prosto besedilo |
| Cel zaslon | na Androidu in iPadu se vklopi ob prvem dotiku kjerkoli na strani (tudi ▶), brez dotika ga brskalnik ne dovoli; povsod je gumb „Cel zaslon“ / „Zapri cel zaslon“. Kdor ga zapre, ga do konca obiska ne dobi več samodejno. iPhone: samo gumb, predvajalnik zapolni vidni del strani, vrstice Safarija ostanejo. V spletni aplikaciji `/app` predvajalnik vidni del zapolni vedno, zato na iPhonu gumba ni |
| Potekla ali izmišljena povezava | „Ta povezava je potekla …“ brez podatkov o otroku; gumb odpre pravi WhatsApp s pripravljenim pozdravom |
| Napaka zvoka | „Zvok se ni naložil.“, namig ZVOK in Poskusi znova, ki z enim dotikom nadaljuje predvajanje |

**Tehnika:** žeton velja 30 dni in je v bazi kot hash; zvok prek podpisanega URL-ja s podporo za Range; Media Session API (zaklenjen zaslon); položaj v `localStorage`; dogodki `open`, `play`, 25/50/75 %, `complete` v `listen_events`; ocena v `feedback`. Vedno temna tema, gumbi ≥ 48 px, brez piškotkov.

⏳ Ročni preizkus v vgrajenem brskalniku WhatsAppa (Android, iOS) in Lighthouse.

## Spletna aplikacija brez WhatsAppa ✅

`/app` je druga pot za starše, ki WhatsAppa nimajo ali ga ne želijo uporabljati. Brez prijave, številke in vprašanj. WhatsApp ostane glavna pot in se ne spremeni; starš uporablja enega od njiju, profila nista povezana.

**Začetek:** en tap na »Poslušaj prvo pravljico« (ali na svet) je privolitev (`consent_logs`, `web-v1`) in hkrati začne predvajanje. Svet in ura sta privzeta. Starš dobi `source = web` in nima številke.

**Ena pravljica na dan:** današnja čaka na prvem zaslonu ves dan. Za današnjo velja in premakne napredek šele, ko jo starš začne predvajati, zato zamujen večer ničesar ne preskoči. Drug svet velja takoj, če današnja še čaka, sicer od jutri. Ko v izbranem svetu ni več nove, pride nova iz drugega sveta (zadnja objavljena), izbira sveta pa ostane; ponovitev pride šele, ko je otrok slišal vse. Svetovi so gumbi na prvem zaslonu (samo tisti z objavljeno pravljico in posnetkom): izbira takoj zamenja današnjo pravljico, če še čaka, sicer prizor in napoved jutrišnje; kadar v izbranem svetu nove ni, aplikacija to napiše. »Poslušaj spet« kaže zadnjih 6. Do trije otroci, vsak s svojim svetom; ura in premor veljata za družino. Premor utiša samo obvestila.

**Nadaljevanje:** ko starš zapre pravljico in se vrne, se ta nadaljuje takoj in na točnem mestu, brez ponovnega nalaganja. Današnja pravljica se naloži že na prvem zaslonu (razen ob varčevanju s podatki). Predvajanje z zaklenjenega zaslona ali slušalk po izhodu pravljico spet odpre.

**Obvestila (glavni opomnik):**

| Trenutek | Kaj vidi starš |
| --- | --- |
| Po prvi pravljici | cel zaslon »Jutri te čaka nova pravljica« z gumbom »Vklopi obvestila«; vprašanje telefona pride šele po tem tapu, ker zavrnjenega stran ne more ponoviti |
| Ne zdaj | vrstica nad pravljico, še eno vabilo dve pravljici pozneje, nato nič več samodejno |
| iPhone v Safariju | trije koraki do ikone na začetnem zaslonu (iOS 16.4 ali novejši); ikona starša prepozna po osebnem naslovu |
| Blokirano ali nepodprt brskalnik | navodila; pravljica deluje naprej |
| Vsak večer ob izbrani uri | eno na družino: »Lahko noč, {ime}! 🌙« in naslov; odpre pravljico otroka. Ne pride, če je današnja že začeta, med premorom ali po 21:45. Ob napaki ponovitev po 5, 15 in 30 minutah |

**Nastavitve:** ime, svet, dodaj otroka, obvestila, ura, premor, namestitev aplikacije, povej naprej, sporočilo nam, pomoč z osebno povezavo za drugo napravo, izbris vseh podatkov.

**Povej naprej:** gumb v glavi prvega zaslona in v nastavitvah odpre meni za deljenje na telefonu z besedilom in splošnim naslovom `/app`. Ta ne vsebuje imena otroka, osebne povezave ali oznake starša; prijatelj začne svoj profil. Brskalnik brez menija za deljenje povezavo kopira.

**Namesti aplikacijo:** vrstica v nastavitvah na Androidu in računalniku odpre okno brskalnika za namestitev. Kjer tega okna ni (iPhone, Firefox) ali ga je starš zaprl, pokaže korake do ikone na začetnem zaslonu; v brskalniku druge aplikacije napoti v Safari oziroma Chrome. V nameščeni aplikaciji vrstice ni.

**Zanesljivost:** po vklopu pride potrditveno obvestilo in aplikacija pove, če ga v 20 sekundah ni bilo. V nastavitvah (Obvestila) je »Pošlji poskusno obvestilo«. Ob vsakem obisku aplikacija preveri dovoljenje in naročnino; izgubljeno obnovi sama, sicer pokaže »Obvestila na tej napravi ne delujejo več«. Prehodna napaka se ponovi takoj, nato čez 5, 15 in 30 minut. Ponovitev ni napovedana kot nova pravljica. Brskalnik v drugi aplikaciji (Instagram, Facebook) dobi napotek za Safari oziroma Chrome.

⏳ E-pošta kot rezerva za starše brez obvestil (potrebuje ponudnika in domeno) in preizkus na pravih telefonih.

## Spletna stran 🟡

`/landing` (na `/` preusmeritev). Cilj je en: odpreti WhatsApp s pripravljenim pozdravom (splošni gumb ali gumb posameznega sveta z `Začni: {svet}`). Videz „slikanica za lahko noč“: nočno nebo, speča luna in liki treh svetov na griču; pisavi Baloo 2 in Nunito (iz paketa, ne Google Fonts). Najprej telefon.

Vsebina: obljuba in gumb „Začni v WhatsAppu“ z oznakami (brezplačno v beti, brez aplikacije, 3–7 let) · Izberi svet (3 kartice) · Tako preprosto je (3 koraki) · Takole izgleda večer · Za mirno glavo (posnamemo sami, skoraj nič podatkov, brez zaslona za otroka) · 5 vprašanj staršev · zaključni gumb in noga. Pod glavnim in zaključnim gumbom ter v vprašanjih je povezava »Brez WhatsAppa? Poslušaj v brskalniku« na `/app`. Brez omembe AI.

**Dokler `WHATSAPP_PUBLIC_NUMBER` ni nastavljena**, je glavni gumb »Poslušaj v brskalniku« (`/app`, svet `/app?world={slug}`), pod njim piše »V WhatsApp pridemo kmalu.«; povezav do WhatsAppa ni. Na računalniku in tablici je v prvem zaslonu še manjša QR koda, ki na telefonu odpre `/app`. Svet brez objavljenih pravljic ima v obeh načinih oznako »Kmalu« namesto gumba in je za ostalimi.

Z nastavljeno številko: vnosa številke ni. Na telefonu gumb odpre `wa.me/<številka>` z napisanim pozdravom in ostane pri roki med branjem; na računalniku in tablici prvi zaslon pokaže QR kodo z isto povezavo, gumb sveta pa kodo za ta svet. Številka je v `WHATSAPP_PUBLIC_NUMBER`. Politika zasebnosti je na `/zasebnost` (pravni pregled še ni opravljen). ⏳ Domena `abrakadabrica.si`, `/pogoji`.

## Admin ✅

Zasebni del na `/admin` za lastnika. Prijava z magic linkom samo za `ADMIN_EMAILS` (in tabela `admin_users`), seja 12 ur. Prikaz polne številke, odobritev, objava, umik in izbris se zapišejo v `admin_audit_log`.

**Navigacija:** Pregled · Ustvari pravljico · Pravljice (števec za pregled) · Studio · Družine · Dostava · Svetovi · Nastavitve.

| Stran | Vsebina | Ključne akcije |
| --- | --- | --- |
| Pregled | **Kaj zdaj:** prioritetni seznam z enim gumbom (neuspele dostave → objava → pregled → snemanje → prazni svetovi → zaloga do bete → nocojšnja dostava); ploščice; zaloga po svetovih; opozorilo, če je simulacija odprta za vse | + Pravljica za svet |
| Ustvari pravljico | svet, vrsta, ključne besede, okvirna zgodba z narekom, opomba | Ustvari osnutek |
| Pravljice | knjižnica s filtri, zaloga po svetovih | Odpri, Umakni |
| Pravljica (detajl) | koraki, odseki, komentarji, verzije, checker, strošek | Upoštevaj komentarje, Prepiši odsek, Odobri, Zavrzi, Odpri studio |
| Studio | seznam za snemanje → studio in objava | Snemaj, Objavi |
| Družine | zamaskirana številka, status, otroci, poslušanje | Odpri |
| Družina (detajl) | otroci s svetom in uro, dostave, privolitve, celoten pogovor | Prikaži številko (revizija), Ustavi |
| Dostava | nocoj po urah, napake in naslednji poskus | Dodeli, Pošlji zapadle, Simuliraj večer, Simuliraj naslednji večer |
| Svetovi | vsa polja sveta s števci znakov, naslovnica | Shrani |
| Nastavitve | pripovedovalci, privzeta ura (18:00–21:30), hitrost teleprompterja, beta zastavice, `min_world_stock`, testne številke za simulacijo, stanje večerne predloge pri Meti | Shrani, Oddaj predlogo v odobritev |

⏳ Ni zgrajeno: Opravila (vrsta jobov), Stroški (graf), urejanje promptov in pravil vsebine v adminu, Pošlji testno sebi, komentar na označeno besedilo, razveljavi verzijo, lastni SMTP za prijavne e-maile.

## Podatkovni model

Migracije so v `supabase/migrations/` in so uveljavljene na `jnnmwfyebtfktqvwpron` (prek Supabase MCP `apply_migration`). RLS je vklopljen (FORCE) na vseh tabelah; dostop ima samo `private.is_admin()` ali service role. Security advisors: 0 opozoril.

| Skupina | Tabele |
| --- | --- |
| Admin | `admin_users`, `admin_audit_log`, `app_settings` |
| Svetovi in epizode | `world_templates`, `story_worlds`, `episodes`, `episode_inputs`, `episode_versions`, `episode_comments`, `recording_takes` (z meritvami kakovosti) |
| AI | `ai_usage`, `prompt_versions`, `content_rules` |
| Družine | `parents`, `children`, `child_progress`, `conversation_state`, `consent_texts`, `consent_logs`, `subscriptions` |
| Dostava in poslušanje | `delivery_schedules`, `stories` (dostava: otrok, epizoda, datum, ponovitev, stanje, `next_attempt_at`), `delivery_logs`, `player_tokens`, `listen_events`, `feedback` |
| Spletna aplikacija | `push_subscriptions` (naprave), `web_notices` (eno obvestilo na družino in dan), `server_keys` (ključa za obvestila, samo service role) |
| Sporočila in opravila | `message_events` (unikaten `provider_message_id`), `outbox`, `jobs` |

**Bucketi** (zasebni): `episode-audio` (objavljene epizode), `takes` (posnetki odsekov in zvočni komentarji), `covers` (naslovnice).

**Unikatni ključi:** `parents.phone_e164`, `message_events.provider_message_id`, `jobs.idempotency_key`, `stories (child_id, delivery_date)`.

Tabele v1 za TTS, interese ter `story_versions`/`story_reviews` niso ustvarjene (nadomeščene z modelom epizod).

## Okolje in skrivnosti

| Spremenljivka | Stanje | Namen |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ Vercel | Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ Vercel | javne poti in runner |
| `ADMIN_EMAILS`, `NEXT_PUBLIC_SITE_URL` | ✅ Vercel | admin, povezave |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` | ✅ Vercel (Production) | osnutki, prepis |
| `CRON_SECRET` | ✅ Vercel + Supabase Vault | runner |
| `ABK_CHAT_SECRET` | ✅ | piškotek simuliranega klepeta |
| `ANTHROPIC_MODEL_WRITER`, `ANTHROPIC_MODEL_FAST`, `ANTHROPIC_WRITER_EFFORT` | neobvezno | zamenjava modelov |
| `WHATSAPP_APP_ID`, `WHATSAPP_WABA_ID`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEST_RECIPIENT`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN` | ⏳ faza 9 | brez njih webhook vrne 503 |
| `SENTRY_*`, `NEXT_PUBLIC_POSTHOG_*` | ⏳ faza 8 | monitoring |
| `ABK_BACKEND=memory`, `ABK_DEV_AUTH_SECRET` | samo lokalno in e2e | brez zunanjih računov |

## Stroški

**WhatsApp** (Slovenija = „Rest of Central & Eastern Europe“; od 1. 10. 2026 so plačljiva tudi sporočila v 24-urnem oknu):

| Postavka | Cena na sporočilo (USD) | Na otroka na mesec (30 večerov) |
| --- | --- | --- |
| Večerna predloga kot Utility | 0,0212 | 0,64 |
| Večerna predloga kot Marketing | 0,0860 | 2,58 |
| „Pošlji kot zvok“ | 0,0212 | 0,21 pri 10 uporabah |
| Onboarding (3–4 sporočila, enkratno) | 0,0212 | 0,06–0,08 enkratno |

Kategorija predloge odloča o ekonomiki: kot Utility WhatsApp pobere okoli 12 % naročnine 4,99 €, kot Marketing okoli polovico. Onboarding iz oglasa „Click to WhatsApp“ je v oknu brezplačne vstopne točke brezplačen.

**AI:** okoli 0,08 € na osnutek (enkratno na epizodo, ne na otroka), prepis nareka nekaj centov na epizodo. **Gostovanje:** Supabase Free in Vercel Hobby za beto; razporejanje prek `pg_cron` (Vercel Hobby cron teče le enkrat na dan).

## Analitika in metrike

Glavna metrika je **število večerov s poslušano pravljico na aktivnega otroka na teden** (cilj beta: vsaj 3). Poslušano pomeni dosegel 50 % v predvajalniku ali zahteval zvok v WhatsApp.

Zdaj se beležijo ✅: dogodki predvajalnika (`listen_events`), ocene (`feedback`), sporočila (`message_events`), privolitve (`consent_logs`), dostave in napake (`stories`, `delivery_logs`), stroški AI (`ai_usage`). ⏳ PostHog lijak in dogodki strežnika (faza 8).

| Metrika | Cilj beta |
| --- | --- |
| Privolitev / prvo sporočilo | ≥ 80 % |
| Čas do prve pravljice (mediana) | < 30 s |
| Uspešna dostava | ≥ 99 % načrtovanih |
| Poslušani večeri na otroka na teden | ≥ 3 |
| Aktivni v 2. tednu | ≥ 8 od 10–15 družin |
| „Ni bilo prav“ na pravljico | < 10 % |
| STOP v prvem tednu | < 20 % |

PostHog bo tekel brez piškotkov in brez osebnih podatkov; identiteta je hash `child_id`.

## Sprejemni kriteriji

(A) avtomatski test, (R) ročni test na pravem telefonu. Odkljukano = pokrito s testom v repozitoriju ali preverjeno na produkciji.

**Spletna aplikacija**

- [x] (A) Od spletne strani do prve pravljice brez vnosa; predvajanje začne isti tap.
- [x] (A) Največ ena nova pravljica na otroka na dan; zamujen večer ne preskoči epizode.
- [x] (A) Največ eno obvestilo na družino na dan, nikoli med premorom ali po 21:45.
- [x] (A) Tuj ključ ali epizoda, ki še ni na vrsti, se ne odpre.
- [ ] (R) Obvestilo pride na Android in na iPhone z ikone ter odpre pravljico.

**Onboarding**

- [x] (A) Od prvega sporočila do prve pravljice je natanko en tap; srečna pot pošlje največ 4 odhodna sporočila.
- [x] (A) Vsa besedila gumbov ≤ 20 znakov, vrstic ≤ 24, opisov ≤ 72, nog ≤ 60.
- [x] (A) »Začni: {svet}« izbere svet in ga omeni v pozdravu.
- [x] (A) Druga tema in Druga ura delujeta iz koraka 4, iz večernega sporočila in iz MENIja; sprememba sveta zamenja še neposlano nocojšnjo epizodo.
- [x] (A) Onboarding ne vpraša za ime; ime samo v MENIju; brez imena „malček“.
- [ ] (A) Test nad vsemi besedili za starše, da ne omenjajo AI.
- [ ] (A) Dotik starega gumba ne spremeni podatkov.
- [ ] (R) Prva pravljica pride v manj kot 5 s po privolitvi na pravem WhatsAppu.

**Dostava**

- [x] (A) Cel dan s 3 otroki: vsak veljaven otrok dobi natanko eno predlogo; dvojni zagon runnerja brez podvajanja.
- [x] (A) STOP 1 minuto pred dostavo prepreči pošiljanje.
- [x] (A) Prehod na poletni in zimski čas ne premakne ure dostave.
- [x] (A) Ponovni poskusi po 5, 15 in 30 minutah, nikoli po 21:45.
- [ ] (A) Simuliran dan s 50 otroki, čas ± 1 min.
- [ ] (R) Predloga s tremi gumbi se pravilno prikaže na Androidu in iOS.
- [ ] (R) „Pošlji kot zvok“ dostavi MP3, ki se predvaja v WhatsAppu.

**Webhook**

- [x] (A) GET verifikacija, napačen podpis → 401, isti `wamid` dvakrat → en učinek, nova številka → onboarding.

**Pravljice**

- [x] (A) Osnutek ima 6 odsekov in 450–650 besed.
- [x] (A) „Upoštevaj komentarje“ spremeni samo komentirane odseke in jih razreši.
- [x] (A) Sprememba po odobritvi vrne v pregled in označi posnetke spremenjenih odsekov kot neaktualne.
- [ ] (A) Checker zavrne 20 pripravljenih slabih primerov (nasilje, posnemljiva nevarnost, angleške besede).
- [ ] Golden skripta (`scripts/golden-drafts.ts`, 5 osnutkov s pravim ključem) še ni pognana.
- [ ] (R) Lastnik posluša 10 pravljic in nobena ne zveni robotsko ali napačno izgovori imena likov.

**Studio**

- [x] (A) 6 odsekov z lažno napravo, pavza, ponovitev odseka, objava; MP3 −16 ± 1 LUFS, mono, 64 kbps.
- [x] (A) Zaprt zavihek med snemanjem ohrani že posnete odseke.
- [ ] (R) Pavza in nadaljevanje ne ustvarita slišnega klika ali vrzeli.
- [ ] (R) 30 s slovenskega nareka se prepiše v manj kot 10 s.
- [ ] (R) Posnetek pilotne epizode zveni dobro na telefonu v otroški sobi.

**Predvajalnik**

- [x] (A) Tuj, potekel ali izmišljen žeton vrne „Povezava je potekla“ brez podatkov o otroku.
- [ ] (A) Lighthouse mobile: Performance ≥ 90, Accessibility ≥ 95.
- [ ] (R) Zvok teče naprej z ugasnjenim zaslonom v vgrajenem brskalniku WhatsAppa.

**Admin**

- [x] (A) Prijava samo za `ADMIN_EMAILS`; tuj e-mail zavrnjen.
- [x] (A) Prikaz polne številke se zapiše v revizijsko sled.
- [x] (A) Otrok nikoli ne dobi iste epizode dvakrat, razen označene ponovitve.
- [ ] (R) Lastnik odobri osnutek na telefonu v manj kot 1 minuti.

**Faza 8–9 (⏳)**

- [ ] (A) Izbris starša ne pusti nobene vrstice ali datoteke.
- [x] (A) Pravi odjemalec pred fazo 9 pošilja samo na `WHATSAPP_TEST_RECIPIENT`.
- [x] (A) Prosta sporočila samo v 24-urnem oknu, sicer predloga.
- [ ] (R) Sprejemni test: ZAČNI s pravega telefona → prva pravljica → naslednji večer predloga ob uri.

## Odprta vprašanja

- [ ] Kategorija predloge `abrakadabrica_pravljica_v2` pri Meti (Utility ali Marketing) — odloči ekonomiko.
- [ ] Ali Meta odobri predlogo z dinamičnim imenom in napovedjo; rezerva je predloga brez napovedi.
- [ ] Prava telefonska številka za WhatsApp (ne sme biti že registrirana) in prikazno ime pri nepreverjenem podjetju.
- [ ] Ilustracije naslovnic 3 svetov: kdo jih nariše in s kakšno licenco.
- [ ] Domena (`abrakadabrica.si`) in podatki podjetja za politiko zasebnosti.
- [ ] Pravni pregled: politika zasebnosti, pogoji, DPIA, pogodbe z obdelovalci (Supabase, Vercel, Anthropic, OpenAI, Meta, PostHog, Sentry); ali je razkritje uporabe AI potrebno.
- [ ] Lastni SMTP (npr. Resend) za prijavne e-maile admina.
- [ ] Vikendi ob drugi uri — privzeto vsak dan isto.

## Viri

- [Meta: interaktivni seznami (omejitve znakov)](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-list-messages)
- [Meta: interaktivni gumbi](https://developers.facebook.com/docs/whatsapp/guides/interactive-messages/)
- [Meta: zvočna sporočila in formati](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/audio-messages)
- [Meta: cene in kategorije predlog](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md)
- [Meta: zaračunavanje servisnih sporočil od 1. 10. 2026](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages.md)
- [360dialog: pravila združevanja gumbov v predlogah](https://docs.360dialog.com/docs/waba-messaging/template-messaging/template-elements)
- [SleekFlow: cene po trgih od 1. 10. 2026](https://sleekflow.io/blog/whatsapp-business-price)
