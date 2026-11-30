# Test na produkciji – 30. 11. 2026

Celoten tok admina (faze 0–4) je bil preizkušen v Chromu na `https://abrakadabrice.vercel.app/admin` z bazo Supabase. Vse, kar ne potrebuje mikrofona ali AI ključev, deluje. Snemanja s pravim mikrofonom ni bilo mogoče preizkusiti, ker brskalnik čaka na tvoje dovoljenje.

## Kaj dela (preverjeno na produkciji)

| Korak | Rezultat | Dokaz |
| --- | --- | --- |
| Prijava z magic linkom | ✅ | ti si se prijavil; e-mail „Confirm Your Signup“ |
| Pregled (zaloga po svetovih) | ✅ | bere 3 svetove iz Supabase |
| Nastavitve: pripovedovalec | ✅ | `app_settings.narrators = ["Klemen"]` v bazi |
| Svetovi: urejanje in shranjevanje | ✅ | „Shranjeno.“, Šepetajoči gozd: pripovedovalec Klemen |
| Ustvari pravljico (pilot, ključne besede, zgodba) | ✅ | osnutek s 6 odseki, 569 besed, ~5:10 |
| Besedilni komentar → AI: upoštevaj komentarje | ✅ | verzija 2, komentar „razrešen v v2“ |
| Prepiši odsek | ✅ | verzija 3, spremenjen samo Uvod |
| Razlika med verzijami | ✅ | prikaz v3 proti v2 |
| Odobri za snemanje | ✅ | stanje „za snemanje“, gumb Odpri studio |
| Nalaganje posnetkov odsekov (strežnik + Storage) | ✅ | 6 × HTTP 200, bucket `takes` |
| Poslušanje in predogled celote | ✅ | 0:17, **−16,0 LUFS**, podpisani URL-ji Supabase |
| Objava v knjižnico | ✅ | MP3 141 KB / 17,6 s (64 kbps), bucket `episode-audio` |
| Umik iz knjižnice | ✅ | stanje „umaknjeno“, posnetek ostane |
| Revizijska sled | ✅ | `admin_audit_log`: approve, publish, archive |

## Česa ni bilo mogoče preizkusiti

- **Snemanje s pravim mikrofonom, narek, zvočni komentarji in preizkus mikrofona.** Chrome je čakal na dovoljenje za mikrofon (`permissions: prompt`), ki ga mora dati človek. Strežniški del posnetkov je preverjen z naloženimi testnimi posnetki, zajem v brskalniku pa samo z e2e testom (lažna naprava).
- **Nalaganje naslovnice sveta.** Pot je enaka kot pri posnetkih (Storage), a v brskalniku ni bila izvedena.
- **Pravi AI in prepis.** Brez `ANTHROPIC_API_KEY` in `OPENAI_API_KEY` je besedilo vzorčno (ponavljajoči se stavki, naslov „Zvezdana in lisička Zvezdana“).

## Popravljeno med testom (commit `e9fe82b`, na produkciji)

1. **Tiho čakanje na mikrofon.** Studio je ostal na „pripravljam mikrofon“ brez razlage, narek pa se ni odzval. Zdaj se pokaže: „Čakam na dovoljenje za mikrofon: klikni »Dovoli« ob naslovni vrstici.“ Pri zavrnitvi, manjkajočem ali zasedenem mikrofonu se pokaže konkretno navodilo.
2. **Odseki v studiu so bili zaklenjeni**, dokler mikrofon ni bil pripravljen. Zdaj jih lahko izbereš takoj.
3. **Razlika med verzijami** je prečrtala cel odsek. Zdaj označi samo spremenjene besede (rdeče izbrisano, zeleno dodano).
4. **Polja z besedilom odsekov** so bila visoka 150 px z notranjim drsnikom. Zdaj se raztegnejo na celo besedilo.
5. **Oznaka verzije** „AI“ pri prepisu odseka → „prepis odseka“; izbrana verzija je označena, v1 ni klikljiva.
6. **Ni bilo mogoče zavreči osnutka** (testni osnutki bi ostali za vedno). Dodan gumb **Zavrzi osnutek** (stanje „umaknjeno“, brez brisanja; zavržen pilot sprosti številko 1).
7. Glava epizode zdaj pokaže pripovedovalca in trajanje; v knjižnici posebna epizoda piše „posebna“ namesto „P“.

## Kaj ostane za izboljšati (predlog prioritet)

| Prioriteta | Kaj | Zakaj |
| --- | --- | --- |
| Visoka | Dodaj `ANTHROPIC_API_KEY` in `OPENAI_API_KEY` na Vercel | brez njiju osnutki niso uporabni za pilot |
| Visoka | Ti preizkusi snemanje na pravem mikrofonu (pavza brez klika, šum, prerezan signal) | edini del, ki ga avtomat ne more preveriti |
| Srednja | Lastni SMTP (npr. Resend) za prijavne e-maile | vgrajeni Supabase pošilja malo e-mailov na uro in jih Gmail rad skrije |
| Srednja | Razveljavi zadnjo verzijo / vrni na prejšnjo verzijo | zdaj je mogoče le ročno prepisati |
| Srednja | Komentar na označeno besedilo (PRD: „komentar na označeno besedilo“) | zdaj se komentira cel odsek |
| Nizka | Seznam „Vrsta za pregled“ na mobilnem telefonu | PRD: odobritev v < 1 min na telefonu |
| Nizka | Brisanje zvočnih komentarjev po 30 dneh | pride s fazo 6 (runner) |

## Testni podatki na produkciji

- „Zvezdana in lisička Zvezdana“ (Šepetajoči gozd, pilot) – **zavržen**, številka 1 je prosta.
- „Luna in majhna skrivnost“ (Zvezdni vlakec, posebna) – objavljena in **umaknjena**; v zalogi se ne šteje.
- Pripovedovalec „Klemen“ v Nastavitvah in pri Šepetajočem gozdu – zamenjaj po želji.
