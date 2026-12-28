# WhatsApp (Meta) – nastavitev po korakih

Kdo kaj naredi:

- **TI** – samo lastnik (prijava, gesla, kode, plačilo, dokumenti, pogoji, kopiranje skrivnosti).
- **AGENT** – Claude prek Chroma (in Vercel/Supabase povezav). Pri označenih z ✋ te pred klikom vpraša.
- **SKUPAJ** – agent odpre stran in pripravi vse, ti opraviš en korak (koda, geslo, skrivnost).

Skrivnosti (app secret, access token) agent **ne prepisuje** iz strani v polja; skopiraš jih ti
(Vercel → Settings → Environment Variables). Agent sam ustvari samo svoje žetone (npr. verify token)
prek Vercel API, kot pri `CRON_SECRET`.

Ocena časa zate: ~45 minut aktivnega dela + čakanje na odobritev predloge (minute do 24 ur).

---

**Stanje 26. 12. 2026:** narejeno A1–A3, B1, B2 in B3 (portfelj, aplikacija `1733189654890018`, testna številka
+1 555 676 0316, javni ID-ji v Vercelu), B4, B5, C1–C3 (webhook potrjen, `messages` naročen), D1 (začasni žeton) ter koda iz
razdelka »Kaj agent naredi v kodi« razen točke 5 (`wa.me`). Odprto: C4, C5, D2, E, F.

**Stanje 27. 12. 2026:** narejeno še C3a, C4, C5, D2, E1 in F4 (sistemski uporabnik `wa-api`, trajni žeton).
E2: Meta je predlogo med pregledom uvrstila v **Marketing** → STOP, čaka na odločitev lastnika (`PROGRESS.md`). Odprto: E2, F1–F3, F5–F7.

Neobjavljeni aplikaciji Meta ne pošilja pravih sporočil, tudi lastnikovih ne. Zato je pred C4 potreben korak C5.

---

## Del A – Meta račun in podjetje (TI, enkrat)

| # | Kdo | Korak |
|---|---|---|
| A1 | TI | Prijava na [business.facebook.com](https://business.facebook.com) z osebnim Facebook računom (vklopljen 2FA). |
| A2 | TI | Ustvari **Business Portfolio** (ime: Abrakadabrica, tvoje ime, e-mail). Verifikacije podjetja zdaj **ne** potrebuješ (do 250 prejemnikov na dan). |
| A3 | TI | [developers.facebook.com](https://developers.facebook.com) → registracija razvijalca (potrditev s telefonom), sprejem pogojev. |

## Del B – Aplikacija in testna številka

| # | Kdo | Korak |
|---|---|---|
| B1 | AGENT ✋ | developers.facebook.com → **Create App** → ime „Abrakadabrica“ → primer uporabe **Connect with customers through WhatsApp**, poveži z Business Portfolio iz A2. (Vpraša pred »Create«; če Meta zahteva geslo, ga vpišeš TI.) |
| B2 | AGENT ✋ | V aplikaciji **Add product → WhatsApp → Set up**. Meta ustvari **WhatsApp Business Account (WABA)** in brezplačno **testno številko**. |
| B3 | AGENT | Iz **WhatsApp → API Setup** prepiše javna ID-ja: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WABA_ID` in iz **App settings → Basic** `WHATSAPP_APP_ID` (to niso skrivnosti) ter jih vpiše v Vercel prek API. |
| B4 | SKUPAJ | **API Setup → To → Manage phone number list → Add**: agent vpiše tvojo številko (✋), **TI** vpišeš kodo, ki jo dobiš na WhatsApp. To je `WHATSAPP_TEST_RECIPIENT`. |
| B5 | TI | **App settings → Basic → App secret → Show** (zahteva geslo) → skopiraj v Vercel kot `WHATSAPP_APP_SECRET` (Sensitive, Production). |

## Del C – Webhook (prejemanje sporočil)

| # | Kdo | Korak |
|---|---|---|
| C1 | AGENT | Ustvari naključni `WHATSAPP_VERIFY_TOKEN`, ga vpiše v Vercel (API) in sproži redeploy. Vrednost ti pokaže samo enkrat, za korak C2. |
| C2 | SKUPAJ | **WhatsApp → Configuration → Webhook → Edit**: agent vpiše Callback URL `https://abrakadabrice.vercel.app/api/webhooks/whatsapp`, **TI** prilepiš verify token iz C1, agent klikne **Verify and save** (✋). Meta pokliče GET; strežnik vrne challenge. |
| C3 | AGENT ✋ | **Webhook fields → messages → Subscribe**. |
| C3a | AGENT ✋ | Admin **Nastavitve → WhatsApp → Vklopi prejem sporočil** (poveže WABA z aplikacijo, `subscribed_apps`). Brez tega Meta sporočil ne pošlje na webhook, čeprav je potrjen. |
| C5 | SKUPAJ | Pred C4: **App settings → Basic → Privacy policy URL** = `https://abrakadabrice.vercel.app/zasebnost` (stran mora biti na produkciji), nato **Publish** ✋. |
| C4 | AGENT | Preizkus: s svojega WhatsAppa pošlješ testni številki »Živjo Abrakadabrica« → agent v adminu Družine preveri, da je prišlo (podpis preverjen, starš ustvarjen). |

## Del D – Pošiljanje (začasni žeton, samo za preizkus)

| # | Kdo | Korak |
|---|---|---|
| D1 | TI | **API Setup → Generate access token** (velja 24 ur) → skopiraj v Vercel kot `WHATSAPP_ACCESS_TOKEN`. Agent sproži redeploy. |
| D2 | AGENT | Preizkus pošiljanja: odgovor na tvoje sporočilo (pozdrav z gumbi) prispe na tvoj telefon. Dokler faza 9 ne prestane vrat, koda pošilja **samo** na `WHATSAPP_TEST_RECIPIENT`. |

## Del E – Predloga za večerno pravljico

| # | Kdo | Korak |
|---|---|---|
| E1 | AGENT | Odda predlogo `abrakadabrica_pravljica_v2` (kategorija **Utility**, jezik sl, besedilo s spremenljivkami {{1}} ime, {{2}} naslov, gumb URL `…/p/{{1}}`, hitra odgovora »Pošlji kot zvok« in »Druga tema«) v adminu: **Nastavitve → WhatsApp → Oddaj predlogo v odobritev** ✋. (WhatsApp Manager je bil 26. 12. za ta račun nedostopen.) Žeton v Vercelu mora biti veljaven. |
| E2 | AGENT | Spremlja status. **Odobrena** → nadaljujemo. **Zavrnjena ali uvrščena v Marketing** → STOP (CLAUDE.md): agent napiše poročilo z razlogom in predlogom popravka. |

## Del F – Produkcija (pred beto)

| # | Kdo | Korak |
|---|---|---|
| F1 | TI | Prava telefonska številka, ki **ni** registrirana na WhatsAppu (nova SIM ali virtualna številka, ki prejme SMS/klic). |
| F2 | SKUPAJ | **WhatsApp Manager → Phone numbers → Add**: agent izpolni obrazec ✋ (prikazno ime »Abrakadabrica«, kategorija), **TI** vpišeš kodo SMS/klica. Prikazno ime Meta odobri (pri nepreverjenem podjetju lahko traja ali ostane le številka). |
| F3 | TI | **Plačilno sredstvo** v WhatsApp Managerju (Payment settings). Agent ga ne vnaša. |
| F4 | SKUPAJ | **Business settings → Users → System users → Add** (Admin) → **Assign assets**: aplikacija, **WhatsApp account** (številka) in **Messaging account** (WABA, predloge); brez zadnjega Graph API vrne napako 100 (agent ✋) → **Generate token** z `whatsapp_business_messaging` in `whatsapp_business_management`, brez izteka → **TI** skopiraš trajni žeton v Vercel kot `WHATSAPP_ACCESS_TOKEN` (zamenja začasnega). |
| F5 | AGENT | Zamenja `WHATSAPP_PHONE_NUMBER_ID` na produkcijsko številko, vpiše isto številko v `WHATSAPP_PUBLIC_NUMBER` (šele ko številka odgovarja vsem: s tem spletna stran preklopi z gumba za brskalnik na gumb in QR kodo za WhatsApp), preveri webhook in predlogo za novo številko. |
| F6 | TI | Domena (npr. abrakadabrica.si) in podatki podjetja za politiko zasebnosti (`docs/company.md`) – faza 8. |
| F7 | TI | Sprejemni test: s telefona napišeš ZAČNI, prejmeš prvo pravljico in naslednji večer predlogo ob svoji uri. |

---

## Kaj agent naredi v kodi (neodvisno od Mete, lahko takoj)

1. Cloud API odjemalec (`graph.facebook.com`): besedilo, gumbi, seznam, CTA gumb, predloga s parametri, zvok (nalaganje MP3 v Meta media).
2. Izbira fake/pravi odjemalec v `env.ts` in zaščita: pred fazo 9 samo `WHATSAPP_TEST_RECIPIENT`.
3. Okno 24 ur: prosta sporočila samo znotraj okna, sicer predloga.
4. Stanja iz webhooka → dostava (dostavljeno, prebrano, neuspelo → ponovni poskus).
5. Landing v pravem načinu odpre `wa.me/<številka>?text=Živjo Abrakadabrica`.
6. Skripta za oddajo in spremljanje predloge.

Vse s testi proti lažnemu Graph API; ob ključih ostane samo vnos v Vercel in preizkus.

## Skrivnosti (Vercel → Production, tip Sensitive)

| Spremenljivka | Kdo vpiše | Skrivnost |
|---|---|---|
| `WHATSAPP_APP_ID` | agent | ne |
| `WHATSAPP_WABA_ID` | agent | ne |
| `WHATSAPP_PHONE_NUMBER_ID` | agent | ne |
| `WHATSAPP_TEST_RECIPIENT` | agent (tvoja številka) | ne |
| `WHATSAPP_VERIFY_TOKEN` | agent (ustvari sam) | da |
| `WHATSAPP_APP_SECRET` | **ti** | da |
| `WHATSAPP_ACCESS_TOKEN` | **ti** | da |
