# Abrakadabrica – PRD v2 (podroben)

Nov 29, 2026 · @Klemen Hrastnik

## Povzetek

Abrakadabrica staršem otrok 3–7 let vsak večer po WhatsAppu pošlje novo, približno petminutno zvočno pravljico v slovenščini, ki nadaljuje zgodbo otrokovega lastnega pravljičnega sveta. v2 ohrani vse odločitve iz v1 (WhatsApp-first, Next.js + Supabase + Vercel, brez mobilne aplikacije) in jih spremeni v specifikacijo, po kateri lahko agent gradi brez dodatnih vprašanj.

Kaj je novo glede na v1:

- **Natančna WhatsApp skripta** z besedili, ki ustrezajo dejanskim omejitvam (gumb 20 znakov, vrstica seznama 24, opis 72).
- **Krajši onboarding:** en sam tap (privolitev); svet in ura sta privzeta, ime otroka starš po želji doda v MENIju (v2.3).
- **Prva pravljica takoj** po onboardingu, ne šele naslednji večer — to je trenutek, ko starš razume vrednost.
- **Slovnica:** vprašanje o spolu je v v2.1 odstranjeno, ker posnetki ne vsebujejo imena otroka.
- **Izbira sveta:** privzeti svet ali svet, izbran na spletni strani; gumb Druga tema je v vsakem večernem sporočilu (v2.2).
- **Dnevna predloga** s tremi gumbi: „Poslušaj pravljico“ (predvajalnik), „Pošlji kot zvok“ (MP3 neposredno v WhatsApp) in „Druga tema“.
- **Nočni način predvajalnika**, ki ne sveti v temni sobi.
- **Admin z urejevalnikom pravljic:** ideja s tipkanjem ali narekom, AI osnutek, pregled po odsekih s komentarji (tudi zvočnimi), studio za snemanje in knjižnica epizod po svetovih (v2.1).
- **Posodobljena ekonomika:** od 1. 10. 2026 Meta zaračuna tudi sporočila znotraj 24-urnega okna, zato je vsako sporočilo v pogovoru strošek in ga skripta minimizira.

UI je narisan v ločenem artefaktu [Abrakadabrica – UI/UX design](https://claude.ai/artifact/HXkHer31QeufR4RVoyxHGH) (19 zaslonov: brand, WhatsApp, predvajalnik, spletna stran, admin); ta dokument je vir resnice za vedenje, besedila in pravila.

**Sprememba v2.1 (30. 11. 2026): pravljice snemamo sami.** AI napiše osnutek po naši ideji (tipkani ali narekovani), mi ga pregledamo s komentarji (tudi zvočnimi) in posnamemo v studiu v brskalniku. Epizode tvorijo knjižnico vsakega sveta in jih poslušajo vsi otroci tega sveta, vsak po svojem vrstnem redu. Ime otroka je zato samo v sporočilu in predvajalniku, vprašanje o spolu je odstranjeno, TTS ni več potreben. Podrobnosti: razdelek Ustvarjanje in snemanje pravljic.

**v2.2–2.3 (30. 11.):** onboarding je en sam tap. Pozdrav je hkrati privolitev, prva pravljica pride takoj, svet in ura sta privzeta. Imena, starosti in interesov ne sprašujemo; ime otroka starš po želji doda v MENIju. Temo in uro starš kadarkoli spremeni z gumboma Druga tema in Druga ura, tudi iz večernega sporočila. V besedilih za starše AI ne omenjamo.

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
| En dotik do pravljice | Iz dnevnega sporočila do zvoka je en dotik; predvajalnik se odpre pripravljen. |
| Gumbi namesto tipkanja | Onboarding je en tap; prosto besedilo samo za ime v MENIju in uro „Druga ura“. |
| Večerno temno | Predvajalnik je temen, brez bele površine, brez animacij, ki bi otroka zbudile. |
| Starš ima nadzor | Vsako sporočilo pove, kako ustaviti; STOP deluje vedno in takoj. |
| Mirno, toplo, kratko | Sporočila do 400 znakov, največ en emoji v besedilu (emoji kot oznaka alineje je dovoljen), nikoli kličajev v nizu. |
| Brez presenečenj | Nikoli več kot eno nenapovedano sporočilo na dan; nikoli trgovskih sporočil. |
| Zasebnost je vidna | Pri privolitvi povezava do politike zasebnosti; ime otroka neobvezno. |

**Ton glasu:** Abrakadabrica je prijazna čarovnica, ki govori staršu (ne otroku), v drugi osebi ednine („ti“), topla in jedrnata. Nikoli otročji govor do starša, nikoli prodajni slog.

## Celotna pot uporabnika

Od prvega sporočila do prve pravljice je en tap in nekaj sekund; nato se ponavlja isti večerni krog, ki ga starš kadarkoli prilagodi ali ustavi.

*[Diagram: pot starša · en tap do prve pravljice · večerna zanka – glej PRD v Claude Docs]*

Prva pravljica pride takoj po privolitvi, ker starš vrednost razume šele, ko jo sliši; večerni krog nato ne zahteva nobenega dejanja razen dotika gumba.

## WhatsApp onboarding: skripta

Onboarding ima **en sam tap**: prvo sporočilo je predstavitev in izrecna privolitev hkrati. Takoj po tapu pride prva pravljica. Svet je privzet ali izbran na spletni strani, ura je 19:30. **Imena, starosti in interesov ne sprašujemo:** Abrakadabrica je orodje za starše, ime otroka za večerni pozdrav starš po želji doda v MENIju. V besedilih za starše AI ne omenjamo; poudarimo, da pravljice posnamemo sami. Besedila spodaj so končna, `{svet}`, `{ura}` in `{ime}` so spremenljivke.

**Vstop.** Vsi kanali (oglas, QR, splet) vodijo na `wa.me/386XXXXXXXX?text=Živjo Abrakadabrica ✨`. Vsako prvo sporočilo neznane številke začne onboarding (razen STOP). Ključne besede ZAČNI in START delujejo vedno.

**Vstop s svetom.** Spletna stran in oglasi imajo lahko gumb za vsak svet, ki odpre WhatsApp z besedilom `Začni: {svet}`. Tak svet postane izbran in ga pozdrav omeni; neznano ime sveta se prezre. **Privzeti svet** je objavljen svet z največ poslušanji v zadnjih 14 dneh (v beti Šepetajoči gozd).

**Omejitve, ki jih skripta spoštuje:** gumb z odgovorom največ 3 na sporočilo in 20 znakov; seznam največ 10 vrstic, naslov vrstice 24 znakov, opis 72, gumb seznama 20; noga 60 znakov.

| # | Tip | Besedilo | Gumbi / vrstice | Shranimo |
| --- | --- | --- | --- | --- |
| 1 | Gumbi (pozdrav je privolitev) | Živjo! ✨ Sem Abrakadabrica. Vsak večer ob {ura} ti pošljem novo 5-minutno zvočno pravljico\[ iz sveta »{svet}«\], posneto z živim glasom. Temo in uro lahko kadarkoli spremeniš. Podatki: abrakadabrica.si/zasebnost. Noga: Ustaviš z besedo STOP | Da, začni ✨ · Kako deluje? | starš (status onboarding), vir (UTM) in svet iz besedila »Začni: {svet}« |
| 1b | Gumbi | Vsak večer dobiš povezavo do nove 5-minutne pravljice, ki jo posnamemo sami. Poslušaš jo v brskalniku ali kot zvok v WhatsAppu, brez aplikacije in gesla. | Da, začni ✨ | — |
| 2 | Tap »Da, začni« | Brez sporočila: tap je izrecna privolitev. | — | privolitev (besedilo koraka 1, verzija, čas, ID sporočila); otrok brez imena, s privzetim svetom in uro 19:30 |
| 3 | CTA URL (servisno, takoj) | 🌙 Tvoja prva pravljica: »{naslov}« {napoved} Raje poslušaš v WhatsAppu? Napiši ZVOK. | Poslušaj | dostava pilotne epizode (epizoda 1) |
| 4 | Gumbi | Pravljice bodo prihajale vsak večer ob {ura} v svetu »{svet}«. Želiš drugo temo ali uro? Tapni spodaj. Vse ostalo, tudi ime otroka za večerni pozdrav, najdeš v MENIju. | Druga tema · Druga ura | — (korak ne zahteva odgovora) |
| 5 | Seznam „Izberi temo“ (po tapu Druga tema) | Zdaj: »{svet}«. Izberi drug svet pravljic: | objavljeni svetovi z zalogo ≥ 14 (ime ≤ 24, opis ≤ 72) | svet; napredek se začne pri epizodi 1 |
| 5b | Besedilo | Odlično ✓ Naslednja pravljica ob {ura} bo že iz sveta »{svet}«. | — | — |
| 6 | Seznam „Izberi uro“ (po tapu Druga ura) | Zdaj prihaja ob {ura}. Izberi novo uro. | 18:30 · 19:00 · 19:15 · 19:30 · 19:45 · 20:00 · 20:15 · 20:30 · 21:00 · Druga ura (napišeš) | ura; velja od jutri, če je do dostave manj kot 4 ure |
| 7 | Besedilo (samo iz MENI → Ime otroka) | Napiši ime ali vzdevek otroka. → Hvala! Zvečer: »Lahko noč, {ime}! 🌙 …« | — | ime (1–20 črk), neobvezno |

**Pravila skripte:**

- Tap »Da, začni« je izrecna privolitev: besedilo koraka 1 pove, kaj bo starš prejemal, kje so podatki o zasebnosti in kako se ustavi. Shranimo besedilo, verzijo, čas in ID sporočila.
- Gumba Druga tema in Druga ura delujeta vedno, ne samo v koraku 4: tudi v vsakem večernem sporočilu (Druga tema) in v MENIju. Sprememba sveta zamenja nocojšnjo epizodo, če še ni poslana.
- Ime otroka v onboardingu ne sprašujemo. Starš ga doda kadarkoli v MENIju (Ime otroka); prosto besedilo izven tega koraka se nikoli ne shrani kot ime. Brez imena se večerno sporočilo začne z „Lahko noč, malček!“.
- „Dodaj otroka“ (MENI) doda otroka s privzetim svetom in isto uro kot prvi otrok ter zanj pošlje korak 4. Ko je otrok več, se brez imen prikažejo kot „Otrok 1“, „Otrok 2“. Beta omejitev: 3 otroci.
- Brez tapa »Da, začni«: en opomnik po 3 urah, nato nič; nedokončan profil se izbriše po 30 dneh.
- Prva pravljica je pilotna epizoda (epizoda 1) privzetega ali izbranega sveta, vnaprej posneta, zato pride v nekaj sekundah.
- Srečna pot pošlje 3 sporočila (pozdrav, prva pravljica, korak 4); vsako je plačljivo (glej Stroški).
- V besedilih za starše (WhatsApp, spletna stran, predvajalnik) AI ne omenjamo; uporaba AI pri pisanju je interno orodje ekipe, vsako pravljico pregledamo, uredimo in posnamemo sami.

## Stanja pogovora in robni primeri

Pogovor je eksplicitni avtomat stanj, shranjen v `conversation_state` (stanje, trenutni otrok, verzija koraka, števec napak). Vsako dohodno sporočilo najprej preveri globalne ukaze (STOP ima prednost), nato ga obdela trenutno stanje.

*[Diagram: avtomat stanj · en tap do prve pravljice · stanja po njem – glej PRD v Claude Docs]*

Stanje se shrani po vsakem koraku, zato starš lahko nadaljuje kadarkoli; STOP je edini prehod, ki velja iz vsakega stanja.

**Pravila obdelave:**

- Sporočila istega starša se obdelujejo zaporedno (zaklep po `parent_id` v čakalni vrsti), nikoli vzporedno.
- ID gumba vsebuje korak in verzijo (`age:v2:5`); dotik starega gumba se ignorira in trenutni korak se pošlje znova.
- Vsak webhook se deduplicira po `wamid`; ponovljen dogodek ne sproži ničesar.

| Primer | Vedenje |
| --- | --- |
| Starš tipka namesto dotika gumba | Prepoznamo prosti vnos („da“ ali „ja“ → privolitev, „19.30“ → ura); sicer: „Tega nisem razumela 🙂 Prosim, izberi eno od možnosti.“ in isti korak znova. |
| 3 nerazumljeni odgovori zapored | „Napiši POMOČ, če se je kaj zataknilo.“ Admin dobi opozorilo v vrsti „Potrebuje pomoč“. |
| Glasovno sporočilo, slika, nalepka | „Zaenkrat razumem samo besedilo in gumbe 🙂“ in isti korak znova. Vsebine ne shranimo. |
| Vprašanje sredi onboardinga („koliko stane?“) | Ključne besede CENA, ZASEBNOST, KAJ JE TO dobijo kratek odgovor, nato isti korak znova. |
| Neprimerno ime (kletvica, URL, številke) | Ime zavrnemo: „To ime ne bo delovalo v pravljici. Poskusi z drugim ali napiši MENI za preklic.“ |
| Opuščen onboarding | En opomnik po 3 urah, če je 24-urno okno še odprto: „Še vedno lahko nadaljujeva, kjer sva ostala: …“ Nato nič. Po 30 dneh izbris. |
| Vrnitev po več kot 24 urah | Starčevo sporočilo spet odpre okno; nadaljujemo od shranjenega koraka z „Lepo, da si spet tu! Nadaljujva.“ |
| STOP med onboardingom | Takojšnja odjava, potrditev, nedokončan profil se izbriše po 30 dneh. |
| Ponovni ZAČNI po STOP | „Najdem tvoje prejšnje nastavitve za {ime}. Ali želiš, da ti z njimi spet vsak večer pošiljam pravljice?“ gumba Da, nadaljuj · Začniva znova; tap je nova izrecna privolitev. |
| Dostava ne uspe 3 večere zapored (blokada, izbrisan račun) | Status `unreachable`, dostava se ustavi, admin vidi razlog iz kode napake. |
| Tuja številka (npr. +43) | Dovoljena; ure veljajo po času v Ljubljani, kar pove POMOČ. |
| Več kot 20 sporočil v minuti | Omejitev: odgovarjamo enkrat na 5 s, presležek se zabeleži. |
| Dva starša za istega otroka | Vsak ima svoj profil in svoj svet; združevanje profilov ni v MVP. |
| Otrok 8+ let | Sprejmemo, zgodbe pišemo kot za 7 let. |

## Dnevno sporočilo s pravljico

Vsak večer ob izbrani uri gre ena predloga na otroka: kratko toplo besedilo, gumb za predvajalnik, gumb za zvok v WhatsAppu in gumb Druga tema (v2.2). Predlogo vedno pošljemo kot predlogo, tudi ko je 24-urno okno odprto, ker je od 1. 10. 2026 cena enaka in je pot ena sama.

**Predloga `pravljica_vecer_v1`** (jezik `sl`, zahtevana kategorija Utility — go/no-go iz v1):

| Del | Vsebina | Omejitev |
| --- | --- | --- |
| Glava | brez (v1.1: slika naslovnice sveta) | — |
| Telo | Lahko noč, {{1}}! 🌙 Nocošnja pravljica se imenuje »{{2}}«. {{3}} Udobno se namestita in pritisnita spodnji gumb. | 3 spremenljivke, telo se ne začne ali konča s spremenljivko |
| Noga | Ustavi: STOP · Nastavitve: MENI | 60 znakov |
| Gumb 1 (URL) | Poslušaj pravljico → `https://abrakadabrica.si/p/{{1}}` | spremenljivka samo na koncu URL-ja |
| Gumb 2 (hitri odgovor) | Pošlji kot zvok | najprej URL, nato hitri odgovori (ne prepletamo) |
| Gumb 3 (hitri odgovor) | Druga tema | odpre seznam svetov (korak 6 skripte); deluje tudi več dni pozneje |

Spremenljivke: `{{1}}` ime ali vzdevek v imenovalniku (brez imena: „malček“), `{{2}}` naslov (največ 40 znakov), `{{3}}` napoved v enem stavku (največ 120 znakov, brez preloma vrstice, brez vprašanja „ali“). Spremenljivka gumba je žeton predvajalnika.

**Primer, kot ga vidi Maja ob 19:30:**

> Lahko noč, Zala! 🌙 Nocošnja pravljica se imenuje »Lisička Zvezdana in izgubljena lučka«. Zvezdana opazi, da je kresšnička Mila pozabila, kako se sveti. Udobno se namestita in pritisnita spodnji gumb.
>
> Ustavi: STOP · Nastavitve: MENI
>
> &#91;Poslušaj pravljico\] \[Pošlji kot zvok\]

**„Pošlji kot zvok“** (ali beseda ZVOK): v odprtem oknu pošljemo MP3 kot navadno zvočno sporočilo (ne glasovno, da WhatsApp ne prikazuje prepisa besedila). MP3 je mono, 48 kbps, okoli 2 MB, daleč pod omejitvijo 16 MB.

**Pravila dostave:**

- Predloga gre ob `local_time` ± 1 minuta; nikoli pred 18:00 in nikoli po 21:45.
- Če dostava ne uspe, ponovni poskus po 5, 15 in 30 minutah; po 21:45 se ne poskuša več, pravljica ostane na voljo v predvajalniku.
- Pavza, SKIP, STOP in potekel dostop se preverijo tik pred pošiljanjem, ne samo ob pripravi.
- Če Meta predlogo uvrsti v Marketing ali zavrne: rezervna predloga brez napovedi (samo ime in gumb) in ponovna oddaja; če tudi ta ne gre skozi, se projekt ustavi pred beto (go/no-go).

## Meni in ukazi

Staršu si ni treba zapomniti nobenega ukaza: beseda MENI (omenjena v nogi vsake dnevne predloge) odpre seznam vseh nastavitev. Ukazi v prostem besedilu delujejo kot bližnjice.

**MENI** — seznam „Odpri meni“, telo: „Kaj želiš urediti?“ Če ima starš več otrok, vsaka akcija, vezana na otroka, najprej vpraša „Za koga?“ z gumbi imen.

| Vrstica (24 zn.) | Opis (72 zn.) | Kaj se zgodi |
| --- | --- | --- |
| Preskoči nocoč | Nocoč ne pošljem pravljice | Takoj; potrditev „Nocoč bo tiho. Jutri spet ob {ura}.“ |
| Premor | Ustavim pravljice za nekaj dni | Gumbi 3 dni · 7 dni · Do preklica; ob izteku se pravljice samodejno nadaljujejo z navadno dnevno predlogo |
| Druga ura | Zdaj: {ura} | Seznam ur (korak 7 skripte); velja od naslednjega večera, če je do dostave manj kot 4 ure |
| Druga tema | Izberi drug svet pravljic | Korak 6 skripte; napredek v starem svetu se ohrani, če se starš vrne |
| Ime otroka | Za pozdrav v večernem sporočilu | „Napiši ime ali vzdevek otroka.“ 1–20 črk; potrditev s primerom večernega pozdrava |
| Dodaj otroka | Pravljice za še enega otroka | Privzeti svet in ista ura; potrditev s korakom 4 (Druga tema · Druga ura) |
| Kako nam gre? | Povej, kaj ti je všeč in kaj ne | Prosto besedilo → `feedback`, zahvala |
| Pomoč in kontakt | Pogosta vprašanja in e-pošta | Kratek odgovor + pomoc@abrakadabrica.si |
| Odjava | Ustavim vsa sporočila | Kot STOP |
| Izbriši podatke | Trajno izbrišem profil in pravljice | Potrditev Da, izbriši vse · Prekliči; izbris v 24 urah |

**Bližnjice v prostem besedilu** (neobčutljivo na velike črke in šumnike, prepoznamo samostojno besedo):

| Ukaz | Sinonimi | Vedenje |
| --- | --- | --- |
| STOP | ODJAVA, ODJAVI, NEHAJ, NE POŠILJAJ | Takoj, brez potrditve: „Odjava je potrjena. Ne bom ti več pošiljala pravljic. Če si premisliš, napiši ZAČNI.“ Prekliče vse načrtovane dostave. |
| PAVZA | PAUSE, PREMOR | Kot vrstica Premor |
| NADALJUJ | RESUME | Konča premor, potrdi naslednjo dostavo |
| PRESKOČI | SKIP | Kot Preskoči nocoč |
| URA | — | Kot Druga ura |
| MENI | NASTAVITVE, MENU | Odpre meni |
| ZVOK | — | Pošlje MP3 zadnje pravljice |
| POMOČ | HELP, POMAGAJ | Pomoč in kontakt |
| ZAČNI | START | Onboarding ali ponovna prijava |
| IZBRIŠI | — | Kot Izbriši podatke |

Vsako drugo prosto sporočilo aktivnega starša dobi: „Hvala za sporočilo! 🌙 Za nastavitve napiši MENI.“ in se shrani kot povratna informacija za admin (brez odgovora AI-ja, ker vsak odgovor stane in tvega neprimeren odgovor).

## Življenjski cikel

Starš ima en status računa, vsak otrok pa svoj status dostave; dostava teče samo, ko sta oba aktivna in velja privolitev.

| Status starša | Pomen | Dostava |
| --- | --- | --- |
| `onboarding` | Začel, še ni privolil | Ne |
| `trial` | 7 dni od privolitve | Da |
| `beta` | Zaprta beta, brez plačila (flag `BETA_MODE`) | Da |
| `active` | Plačljiva naročnina (Stripe, po beti) | Da |
| `past_due` | Plačilo ni uspelo, 3 dni milosti | Da, nato `paused` |
| `paused` | Premor do datuma ali do preklica | Ne |
| `stopped` | STOP; privolitev preklicana | Ne |
| `unreachable` | 3 neuspele dostave zapored | Ne |
| `deleted` | Podatki izbrisani, ostane le anonimen zapis o preklicu privolitve | Ne |

**Sporočila, ki jih pošljemo sami (brez starčevega sporočila):** samo spodnje predloge. Vse ostalo je odgovor na starčevo sporočilo.

| Predloga | Sprožilec | Kategorija | Besedilo |
| --- | --- | --- | --- |
| `pravljica_vecer_v1` | Vsak večer ob uri | Utility (zahtevamo) | glej prejšnji razdelek |
| `trial_konec_v1` | 6. dan triala, 10 minut po pravljici | Utility | Brezplačni teden pravljic za {{1}} se izteče jutri. Če želiš nadaljevati, naročnina stane 4,99 € na mesec in jo lahko kadarkoli prekličeš. Gumba: Nadaljuj (URL do Stripe) · Ne, hvala |
| `placilo_ni_uspelo_v1` | Stripe `invoice.payment_failed` (zadnji poskus) | Utility | Plačilo za Abrakadabrico ni uspelo. Pravljice tečejo še 3 dni. Gumb: Uredi plačilo (URL) |

V beti pošiljamo samo `pravljica_vecer_v1`. Po beti gre opomnik o koncu triala 6. dan, 10 minut po pravljici; to je edini dan, ko starš dobi dve sporočili.

**Plačilna pot (po beti):** gumb Nadaljuj odpre `abrakadabrica.si/narocnina/{zeton}` → povzetek (otroci, cena, preklic kadarkoli) → Stripe Checkout → webhook nastavi `active` → potrditev v WhatsAppu, ker je starš med tem pisal ali tapnil gumb (okno odprto). „Ne, hvala“ → „Razumem. Po jutrišnji pravljici se ustavim. Hvala, da sta poslušala! 🌙“ in status `stopped` po zadnji pravljici.

**Izbris:** IZBRIŠI ali admin → v 24 urah izbrišemo starša, otroke, svetove, pravljice, zvok, žetone in dogodke; ohranimo samo zapis „privolitev preklicana“ s hashem številke (dokaz za Meto in GDPR).

## Pravljični svet in engine

Kakovost produkta je kontinuiteta: vsak otrok ima svoj svet z liki, ki se jih spominja, in tedenski lok zgodbe, vendar mora biti vsaka pravljica razumljiva sama zase, ker otrok kakšen večer zamudi.

### Predloga sveta in primerek sveta

Admin ureja **predloge svetov** (knjižnica, 2–3 na interes, za MVP 8). Ob privolitvi ali izbiri Druga tema se predloga kopira v **primerek sveta** otroka, ki se nato razvija.

| Polje | Predloga | Primerek |
| --- | --- | --- |
| Ime, okolje, ton | Da | kopija |
| Junak (ime, vrsta, lastnost, slabost, ki jo premaguje) | Da | kopija, raste |
| Spremljevalci (2–3) in kraji (3–5) | Da | dopolnjujejo se |
| Ritual za lahko noč (npr. junak pogleda zvezde in zaželi lahko noč) | Da | nespremenljiv |
| Prepovedani elementi sveta | Da | + izključene teme otroka |
| Pilotna epizoda (posneta, brez imena otroka) | Da | — |
| Zaklenjena dejstva (kanon) | začetna | dodajajo se po vsaki epizodi |
| Odprte niti, dnevnik epizod (povzetek 2 stavka) | — | po vsaki epizodi |

### Struktura zgodb

- **Tedenski lok:** 7 epizod; epizoda 1 postavi majhen cilj (npr. najti izgubljeno zvezdo), 2–6 so samostojne pustolovščine, ki cilj premaknejo, 7 ga sklene. Nato nov lok.
- **Ena epizoda, 5 delov:** (1) znan kraj in opomnik na prejšnji večer v največ dveh stavkih, (2) majhen problem, (3) dva poskusa, (4) rešitev s prijaznostjo, pogumom ali sodelovanjem, (5) umiritev in ritual za lahko noč.
- **Energija pada:** zadnja četrtina ima krajše stavke, počasnejši tempo, besede o tihem, toplem, mehkem; nobenega novega zapleta.
- **Otrok v zgodbi:** posnetki so skupni vsem otrokom sveta, zato otrok ni lik z imenom; pripovedovalec poslušalca nagovori brez imena („Lahko noč tudi tebi, ki poslušaš.“). Ime otroka je samo v sporočilu in predvajalniku.

### Pravila po starosti

Cilj je čas poslušanja, ne število besed; število besed se kalibrira z izmerjeno hitrostjo TTS (privzeto 110 besed na minuto umirjenega branja na glas).

| Starost | Trajanje | Besede (začetno) | Stavek | Posebnosti |
| --- | --- | --- | --- | --- |
| 2–3 | 3–4 min | 350–420 | do 10 besed | ponavljanje, zvočne besede, en lik in en problem |
| 4–5 | 5 min | 500–580 | do 14 besed | humor, dva lika, preprost dialog |
| 6–8 | 5–6 min | 580–660 | do 18 besed | več dialoga, majhna uganka, tedenski lok bolj viden |

### Slovenščina (trda pravila, preverja jih checker)

- Knjižna, naravna slovenščina; brez angleških besed in kalkov („naredil je smisel“ ni dovoljeno).
- Pravilna **dvojina** („lisička in zmajček sta šla“) in pravilno **sklanjanje imen** (Zala, Zale, Zali, Zalo); velja za imena likov.
- Števila z besedami („tri zvezde“), brez okrajšav in znakov (%, &, …), ker jih TTS bere slabo.
- Navednice „…“, dialog z jasno navedbo govorca.
- Imena likov imajo v kanonu zapisan naglas, da jih vsi pripovedovalci izgovarjajo enako.

### Vsebinska pravila

| Ni dovoljeno nikoli | Dovoljeno nežno, z razrešitvijo |
| --- | --- |
| Nasilje, poškodbe, smrt, bolezen, pošasti, ki preganjajo | Nežni strah (tema, nevihta), ki ga lik premaga |
| Posnemljiva nevarnost: ogenj, samostojen odhod ponoči, skrivanje pred starši, pogovor z neznanci, plezanje, stvari v usta | Majhna nerodnost, ki se konča s smehom |
| Izguba ali zapuščanje staršev | Kratka ločitev prijateljev, ki se hitro srečata |
| Blagovne znamke, resnične osebe, religija, politika | Prazniki kot letni čas (sneg, darila) brez verske vsebine |
| Stereotipi o spolu, posmeh telesu, sarkazem | Različni liki, ki si pomagajo |
| Teme, ki jih je starš izključil | — |

### Cevovod

1. **Ideja** (lastnik): svet, vrsta epizode, ključne besede, okvirna zgodba s tipkanjem ali narekom.
2. **Planer** (cenejši model) → JSON: naslov (do 40 zn.), napoved (do 120 zn.), korak loka, 6 odsekov z namenom vsakega, nova dejstva.
3. **Pisec** (močnejši model) → besedilo 6 odsekov po pravilih zgoraj; kontekst: kanon, povzetki objavljenih epizod sveta, odprte niti, ideja.
4. **Deterministični pregledi** (brez AI): število besed ±30 %, prepovedane besede, števke, angleške besede, dolžina naslova in napovedi.
5. **Checker** (cenejši model) → ocene in trda vrata kot prej; rezultat je viden v pregledu, ne blokira, ker odloča človek.
6. **Pregled s komentarji** (lastnik) → AI popravi samo komentirane odseke; ponavljamo do odobritve.
7. **Snemanje v studiu** → objava v knjižnico; povzemalnik doda povzetek in nova dejstva v kanon sveta.

### Zvok

- Vsi posnetki nastanejo v studiu (glej Ustvarjanje in snemanje pravljic); TTS v v2.1 ne uporabljamo.
- MP3 mono 64 kbps, normaliziran na −16 LUFS; en posnetek na epizodo, shranjen trajno, dokler je epizoda objavljena.
- Zvočni posnetki nareka in zvočnih komentarjev se po prepisu oziroma razrešitvi izbrišejo v 30 dneh.

### Rezervne pravljice

Rezerva so posnete „posebne epizode“ sveta (najmanj 3 na svet), ki ne spreminjajo kanona. Uporabijo se, ko otrok pride do konca zaloge in ni ponovitve z dobro oceno.

## Ustvarjanje in snemanje pravljic

Pravljice napiše AI po naši ideji, posnamemo pa jih sami: vnesemo okvirno zgodbo (s tipkanjem ali narekom), AI sestavi 5-minutni osnutek, ki ga pregledamo po odsekih s komentarji (tudi zvočnimi), nato ga v studiu v brskalniku preberemo in posnamemo. Objavljena epizoda gre v knjižnico sveta in jo poslušajo vsi otroci tega sveta.

*[Diagram: od ideje do epizode · 2 človeški odobritvi · 2 zanki popravkov – glej PRD v Claude Docs]*

Zanka komentarjev se ponavlja, dokler besedilo ni dobro; zanka ponovnega snemanja zamenja le posamezen odsek, ne cele pravljice.

**Posledica za produkt:** posnetek ne more vsebovati imena posameznega otroka. Ime ostane v večernem sporočilu („Lahko noč, Zala!“) in v predvajalniku. Vprašanje o spolu v onboardingu odpade, ker je služilo samo slovnici v pravljici.

### 1. Nova pravljica: ideja

| Polje | Vsebina |
| --- | --- |
| Svet | Izbira iz predlog; določi like, kanon in ritual za lahko noč |
| Vrsta | Pilot (epizoda 1) · navadna epizoda (korak tedenskega loka 1–7) · posebna epizoda (rezerva) |
| Ključne besede | Čipi, Enter doda novega (npr. kresnička, izgubljena lučka, pogum) |
| Okvirna zgodba | Večvrstično polje z gumbom za mikrofon; 1–5 stavkov o tem, kaj se zgodi |
| Ciljna dolžina | 5 min, približno 550 besed pri 110 besedah na minuto umirjenega branja |
| Opomba za AI | Neobvezno (npr. „bolj smešno“, „brez dialoga v uvodu“) |

**Narek namesto tipkanja:** dotik mikrofona začne snemati (števec časa, merilnik glasnosti, gumb Ustavi). Po ustavitvi strežnik govor prepiše v slovenščino (Whisper ali podoben model s podporo za slovenščino) in prepis vstavi na mesto kazalca, kjer ga lahko urediš. Zvok nareka se po prepisu izbriše. Isti narek deluje pri komentarjih.

**Ustvari osnutek** zažene planer, pisca in varnostni pregled (približno 30 s) ter odpre pregled.

### 2. Pregled osnutka

Osnutek je razdeljen na 6 odsekov, ki ustrezajo strukturi epizode: Uvod · Težava · Poskusi · Rešitev · Umiritev · Ritual za lahko noč. Vsak odsek je urejljiv blok s številom besed in ocenjenim časom branja.

- **Komentarji na odsek ali na označeno besedilo**: besedilni ali zvočni (posnetek do 60 s s samodejnim prepisom pod predvajalnikom). Komentar ima avtorja, čas in status odprt/razrešen.
- **AI: upoštevaj komentarje** prepiše samo odseke z odprtimi komentarji, ustvari novo verzijo in komentarje razreši s povezavo na spremembo. Razlika med verzijama je vidna.
- **Prepiši odsek** z navodilom, **Ustvari znova** cel osnutek, ročno urejanje kadarkoli.
- **Varnostni pregled** (isti checker kot prej) je viden ob strani in se ponovi po vsaki verziji.
- **Odobri za snemanje** zaklene besedilo. Vsaka kasnejša sprememba vrne osnutek v pregled in označi posnetek spremenjenega odseka kot neaktualen.

### 3. Studio za snemanje

Studio je celozaslonski pogled za tablico ali računalnik: besedilo teče kot teleprompter, medtem ko ga bereš in snemaš. Zgoraj sta izbira mikrofona, merilnik glasnosti in čas posnetka proti ciljnemu; sredina je velik teleprompter (28–36 px, nastavljivo), kjer je trenutni odsek poudarjen, prebrani zatemnjeni, naslednji že viden; ob strani je seznam odsekov s stanjem posnetka.

| Gumb | Bližnjica | Kaj naredi |
| --- | --- | --- |
| Snemaj | R | Odštevanje 3-2-1, nato snemanje trenutnega odseka |
| Pavza / Nadaljuj | preslednica | Ustavi snemanje in pomik besedila; nadaljuje na istem mestu |
| Naslednji odsek | → | Zaključi posnetek odseka in premakne teleprompter |
| Ponovi odsek | Backspace | Zavrže posnetek trenutnega odseka in ga začne znova |
| Na začetek | Home | Po potrditvi zavrže posnetke te seje in začne pri 1. odseku |
| Stop | Esc | Konča sejo in odpre poslušanje |

- **Pomik besedila:** ročni (Naslednji odsek) ali samodejni s hitrostjo v besedah na minuto (privzeto 110), ki se med pavzo ustavi.
- **Posnetek po odsekih:** vsak odsek je svoj posnetek; ponovitev zamenja samo tega. Pri objavi se odseki zlepijo s premorom 0,6 s (1,2 s pred ritualom) in 2 s tišine na koncu.
- **Po Stop:** poslušanje celote ali posameznega odseka, ponovno snemanje odseka, polje Pripovedovalec (ime se pokaže v predvajalniku), **Objavi v knjižnico**.
- **Kakovost:** opozorilo pri prerezanem ali pretihem signalu; 2 s tišine pred začetkom za merjenje šuma ozadja; normalizacija glasnosti na −16 LUFS pri objavi; MP3 mono 64 kbps (okoli 2,4 MB za 5 minut).
- **Tehnika:** `getUserMedia` in AudioWorklet zajameta zvok, MP3 se kodira v brskalniku (WASM). Vsak končan odsek se takoj shrani v IndexedDB in naloži v Supabase Storage, zato zaprt zavihek ne izgubi že posnetih odsekov.

### 4. Knjižnica in dodeljevanje

- Vsak svet ima oštevilčen niz objavljenih epizod; vsak otrok ima svoj napredek in vsak večer dobi naslednjo epizodo, ki je še ni slišal.
- V MVP en niz epizod na svet za starost 3–7 (pisan za 4–5 let); ločene starostne različice so v1.1.
- **Zaloga** sveta = objavljene epizode minus napredek najhitrejšega otroka. Admin opozori, ko je zaloga pod 7 (en teden). Privzeti svet in seznam Druga tema vsebujeta samo svetove z zalogo vsaj 14 epizod.
- Ko otrok pride do konca zaloge, dobi ponovitev najbolje ocenjene epizode z oznako „ponovitev“ v napovedi.
- **Za beto:** 3 svetovi × 14 epizod = 42 posnetkov (okoli 3,5 ure zvoka) pred prvim staršem.
- Shranjevanje: posnetek se shrani enkrat na epizodo, ne na otroka, zato 1 GB Supabase Free zadostuje za približno 400 epizod.

## Predvajalnik

Predvajalnik je ena temna mobilna stran na `abrakadabrica.si/p/{žeton}`, ki se odpre iz WhatsAppa in v enem dotiku začne pripovedovati; zasnovan je za temno otroško sobo.

**Postavitev (od zgoraj navzdol):**

1. Majhen logotip (luna) in „Abrakadabrica“ v zatemnjeni barvi.
2. Naslovnica sveta (statična ilustracija predloge sveta, zaobljen kvadrat 240 px) z mehkim sijem.
3. Naslov pravljice (največ 2 vrstici) in podnaslov „Za Zalo · Šepetajoči gozd · 5 min · pripoveduje {pripovedovalec}“.
4. Velik gumb predvajaj/pavza (88 px), levo in desno „−15 s“ in „+15 s“.
5. Drsnik napredka s pretečenim in preostalim časom.
6. Gumb „Zatemni zaslon“: črna prevleka z le drobnim gumbom pavze; samodejno po 10 s predvajanja, dotik jo odstrani.
7. Pod pregibom: „Poslušaj spet“ — zadnjih 6 pravljic istega otroka.

**Stanja:**

| Stanje | Kaj vidi starš |
| --- | --- |
| Nalaganje | Okostje naslovnice in naslova, gumb onemogočen, največ 1 s |
| Pripravljeno | Vse zgoraj; če je shranjen položaj, gumb pravi „Nadaljuj od 2:14“ |
| Predvajanje | Gumb pavza, drsnik se premika, po 10 s zatemnitev |
| Konec | „Lahko noč, Zala 🌙“ in dve tipki: „Všeč nama je“ · „Ni bilo prav“; pri drugi čipi: Prestrašljivo, Predolgo, Dolgočasno, Napačno ime, Glas, Drugo |
| Potekla povezava | „Ta povezava je potekla. Nova pride nocoč ob običajni uri.“ in gumb „Odpri WhatsApp“ |
| Napaka zvoka | „Zvok se ni naložil.“ in gumb „Poskusi znova“; po 2 neuspehih „Napiši ZVOK v WhatsApp in ti ga pošljem tja.“ |

**Tehnika in pravila:**

- Žeton: 22 naključnih znakov (približno 128 bitov), v bazi kot hash, velja 30 dni. Daje dostop do te pravljice in seznama zadnjih 6 pravljic istega otroka, ničesar drugega.
- Zvok prek podpisanega URL-ja (60 min) s podporo za Range, da drsnik deluje brez prenosa cele datoteke.
- Media Session API: naslov, svet in naslovnica na zaklenjenem zaslonu; zvok teče tudi z ugasnjenim zaslonom.
- Položaj se shrani v `localStorage` na 5 s; brez samodejnega predvajanja (brskalniki ga ne dovolijo).
- Deluje v vgrajenem brskalniku WhatsAppa (Android in iOS) — obvezen ročni test.
- Vedno temna tema, kontrast AA, gumbi najmanj 48 px, `prefers-reduced-motion` ugasne sij.
- Proračun: JS pod 60 KB gzip, LCP pod 1,5 s na 4G; brez piškotkov (PostHog brez trajne identitete), zato brez pasice za piškotke.

**Spletna stran** (`abrakadabrica.si`) ima en cilj: odpreti WhatsApp s pripravljenim pozdravom (splošni gumb ali gumb posameznega sveta z besedilom »Začni: {svet}«). Videz „slikanica za lahko noč“ (v2.3): nočno nebo, speča luna in liki treh svetov na griču; pisava Baloo 2 + Nunito. Vsebina od zgoraj: obljuba in gumb „Začni v WhatsAppu“ s tremi zaupanja vrednimi oznakami (brezplačno v beti, brez aplikacije, 3–7 let), Izberi svet (3 kartice z liki, vsaka odpre »Začni: {svet}«), Tako preprosto je (3 koraki z ilustracijami), Takole izgleda večer (primer sporočila), Za mirno glavo (posnamemo sami, skoraj nič podatkov, brez zaslona za otroka), 4 vprašanja staršev, zaključni gumb in noga. Brez omembe AI. Stran je narejena najprej za telefon (starši pridejo iz Instagrama), na namizju je besedilo levo in prizor desno.

## Admin

Admin je zasebni del aplikacije na `/admin` za lastnika: vsak večer mora v pod 2 minutah videti, ali gre vse ven, in v pod 1 minuti popraviti ali odobriti pravljico. Namizje je primarno; Pregled in Vrsta za pregled delujeta tudi na telefonu.

### Navigacija

Leva stranska vrstica: **Pregled · Vrsta za pregled (števec) · Družine · Pravljice · Svetovi · Dostava · Opravila · Stroški · Nastavitve**. Zgoraj desno: gumb „Testna pravljica“, ki je dosegljiv s vsake strani.

### Strani

| Stran | Vsebina | Ključne akcije |
| --- | --- | --- |
| Pregled | Ploščice: aktivne družine, aktivni otroci, nocoč načrtovano / pripravljeno / poslano / dostavljeno / poslušano, neuspele dostave (7 dni), strošek včeraj in na pravljico, konverzija onboardinga (7 dni). Pas „Nocoč“ po urah dostave. Seznam opozoril. | Klik na opozorilo odpre vzrok |
| Vrsta za pregled | Pravljice, ki čakajo: padle na checkerju, 👎 od starša, beta ročni pregled. Vsaka vrstica: otrok (vzdevek), svet, epizoda, razlog, odbijanje časa do dostave. | Odpri, Odobri (A), naslednja (J/K) |
| Družine | Tabela: številka (zamaskirana +386 •• ••• 4521), status, št. otrok, začetek, zadnje poslušanje, konec triala. Iskanje po zadnjih 4 števkah. | Odpri detajl |
| Družina (detajl) | Glava s statusom; zavihki Otroci (kartice: ime, svet, naslednja epizoda, zaloga, ura), Pogovor (dnevnik sporočil in gumbov), Privolitve, Dostave, Povratne informacije. | Premor, Ustavi, Nastavi beta/trial, Prikaži številko (zabeleži se), Izbriši |
| Pravljice | Tabela s filtri: datum, status, svet, starost, ocena checkerja, test/pravo. | Odpri urejevalnik |
| Urejevalnik pravljice | Glej spodaj. | Odobri, Zavrni, Ustvari znova, Ustvari zvok |
| Svetovi | Zavihka Predloge (knjižnica) in Primerki (svetovi otrok). Urejevalnik predloge: vsa polja, naslovnica, pilotna epizoda s predogledom `{ime}`. Primerek: kanon (zaklepanje), liki, odprte niti, časovnica loka (7 pik). | Uredi, Verzioniraj, Posnemi pilot |
| Dostava | Nocoč po urah: čakajoče, poslane, dostavljene, neuspele s kodo napake. Stanje Meta predlog (odobrena, kategorija, kakovost). | Ponovi, Pošlji testno sebi |
| Opravila | Čakalna vrsta: tip, status, poskusi, zadnja napaka, payload. | Ponovi, Prekliči |
| Stroški | Graf stroška na pravljico po dnevih in komponentah (planer, pisec, checker, TTS, WhatsApp), mesečni seznam na družino proti 4,99 €. | Izvoz CSV |
| Nastavitve | Prompti (verzije, aktivna, razlika, test), Pravila vsebine (prepovedane besede, teme), WhatsApp predloge, Beta (ročni pregled), Revizijska sled. | Aktiviraj verzijo |

**Nove strani v v2.1** (navigacija: Pregled · Ustvari pravljico · Pravljice · Studio · Družine · Dostava · Svetovi · Nastavitve):

| Stran | Vsebina | Ključne akcije |
| --- | --- | --- |
| Ustvari pravljico | Svet, vrsta, ključne besede, okvirna zgodba z mikrofonom, opomba za AI | Narek, Ustvari osnutek |
| Pravljice (knjižnica) | Epizode po svetovih s filtri: osnutki, v pregledu, za snemanje, objavljene; števec za snemanje | Odpri pregled ali studio |
| Pregled osnutka | 6 odsekov, komentarji (besedilni in zvočni), varnostni pregled, verzije | AI: upoštevaj komentarje, Prepiši odsek, Odobri za snemanje |
| Studio | Teleprompter, merilnik, posnetki po odsekih, poslušanje | Snemaj, Pavza, Naslednji, Ponovi odsek, Na začetek, Stop, Objavi |
| Svetovi | Predloge in **zaloga** epizod na svet z opozorilom pod 7 | Ustvari pravljico za ta svet |

### Urejevalnik pravljice (ključni zaslon)

V v2.1 urejevalnik nadomesti **Pregled osnutka** (glej Ustvarjanje in snemanje pravljic). Postavitev v treh stolpcih ostaja: levo kontekst sveta, sredina odseki, desno komentarji, varnostni pregled in strošek.

- **Glava:** naslov (urejljiv, 40 zn.), napoved (urejljiva, 120 zn.), čip statusa, „Zala · Šepetajoči gozd · epizoda 12 · dostava danes 19:30 (čez 2 h 10 min)“. Akcije: **Odobri** (primarna), Zavrni, Ustvari znova…, Ustvari zvok.
- **Levo — kontekst:** plan (problem, korak loka), uporabljeni liki in kanon, povzetek prejšnje epizode, nastavitve otroka.
- **Sredina — besedilo:** odstavki kot urejljivi bloki; stavki, ki jih je označil checker, so podvlečeni z razlogom ob strani; spodaj število besed in ocenjeno trajanje; zgodovina verzij z razliko.
- **Desno — kakovost in zvok:** ocene checkerja (1–5) in trda vrata ✓/✗; predvajalnik zvoka z valovno obliko, glas, trajanje; opozorilo „Zvok ni več aktualen“ po urejanju; strošek po korakih.
- **Ustvari znova…** odpre okno: obseg (cela pravljica · samo konec · izbrani odstavek), navodilo (npr. „manj napeto, več humorja“), ohrani naslov da/ne. Rezultat pride kot nova verzija, ki jo primerjaš s staro.
- **Pravila:** urejanje odobrene pravljice jo vrne v `needs_review`; odobritev brez aktualnega zvoka samodejno ustvari zvok; po pošiljanju je pravljica samo za branje.

### Testna pravljica (ustvarjanje brez pošiljanja)

V v2.1 jo nadomesti stran **Ustvari pravljico**: vsak osnutek je „testen“, dokler ni objavljen v knjižnici.

### Beta način ročnega pregleda

V v2.1 ročni pregled ni več način, ampak pravilo: nobena epizoda ne gre k otrokom brez človeške odobritve besedila in posnetka. Večerna dostava le dodeljuje že objavljene epizode.

### Življenjski cikel pravljice

V v2.1 ima **epizoda** statuse osnutek → v pregledu → odobreno → snemanje → posneto → objavljeno → arhivirano (diagram v razdelku Ustvarjanje in snemanje pravljic). **Dostava** otroku ima svoje statuse: dodeljena (ob 15:30) → poslana → dostavljena → poslušana. Dodeljujejo se samo objavljene epizode, zato večerna dostava ne čaka na noben pregled.

**Varnost admina:** prijava z magic linkom samo za `ADMIN_EMAILS`, seja 12 ur, vsak prikaz polne številke ali izbris se zapiše v revizijsko sled.

## Podatkovni model: dopolnitve

Osnova ostaja 13 tabel iz v1; spodaj so samo spremembe in nove tabele, ki jih zahteva v2.

| Tabela | Sprememba | Ključna polja |
| --- | --- | --- |
| `parents` | razširitev | `status` (enum iz življenjskega cikla), `phone_hash`, `source` (UTM), `trial_ends_at` |
| `children` | razširitev | `grammatical_gender` (`f`/`m`/`n`), `age_years`, `age_recorded_at` (v2.2 se ne sprašuje, ostane prazno), `name_forms` JSONB (skloni imena, potrdi admin) |
| `conversation_state` | nova | `parent_id` PK, `state`, `child_id`, `step_version`, `error_count`, `context` JSONB, `updated_at` |
| `world_templates` | nova | `slug`, `name`, `interests[]`, `age_min`, `age_max`, `setting`, `hero`, `companions`, `places`, `ritual`, `forbidden` (JSONB), `pilot_text`, `pilot_audio_path`, `cover_path`, `voice_id`, `version`, `status` |
| `story_worlds` | razširitev | `template_id`, `template_version`, `arc` JSONB (cilj, indeks 1–7), `open_threads` JSONB, `archived_at` |
| `stories` | razširitev | `kind` (`regular`/`pilot`/`fallback`/`test`), `teaser`, `arc_step`, `current_version_id`, `status` (glej diagram) |
| `story_versions` | nova | `story_id`, `version`, `title`, `teaser`, `body`, `source` (`ai`/`admin`/`regenerate`), `instruction`, `checker_result`, `created_by` |
| `story_reviews` | nova | `story_id`, `action` (odobri/zavrni/uredi), `note`, `admin_id`, `created_at` |
| `player_tokens` | razširitev | `token_hash`, `story_id`, `child_id`, `expires_at` (+30 dni), `last_used_at` |
| `listen_events` | nova | `story_id`, `token_id`, `event` (open, play, 25/50/75 %, complete), `position_s` |
| `feedback` | nova | `parent_id`, `child_id`, `story_id`, `source` (player/whatsapp), `rating`, `reasons[]`, `text` |
| `message_events` | razširitev | `direction`, `type`, `template_name`, `wamid`, `status`, `error_code`, `pricing_category`, `billable` |
| `ai_usage` | nova | `story_id`, `step`, `provider`, `model`, `prompt_version`, `input_tokens`, `output_tokens`, `cost_eur`, `latency_ms` |
| `tts_usage` | nova | `story_id`, `provider`, `voice_id`, `characters`, `cost_eur` |
| `prompt_versions` | nova | `name`, `version`, `body`, `is_active` |
| `content_rules` | nova | `kind` (banned\_word, topic), `value`, `is_active` |
| `admin_audit_log` | nova | `admin_id`, `action`, `entity`, `entity_id`, `created_at` |

Pravila: vse tabele z osebnimi podatki imajo `parent_id` za kaskadni izbris; `message_events` hrani besedilo prostih sporočil največ 90 dni, potem samo tip in status.

**Dopolnitve v2.1 (snemanje in knjižnica):**

| Tabela | Sprememba | Ključna polja |
| --- | --- | --- |
| `episodes` | nova | `world_template_id`, `number`, `kind` (pilot/regular/special), `title`, `teaser`, `status` (draft, in\_review, approved, recording, recorded, published, archived), `current_version_id`, `narrator`, `duration_s`, `audio_path`, `rating`, `published_at` |
| `episode_inputs` | nova | `episode_id`, `keywords[]`, `outline`, `dictation_transcript`, `ai_note`, `target_seconds` |
| `episode_versions` | nova | `episode_id`, `version`, `sections` JSONB (`key`, `label`, `text`), `source` (ai, manual, ai\_comments), `checker_result`, `prompt_version` |
| `episode_comments` | nova | `episode_id`, `version`, `section_key`, `quote`, `kind` (text/voice), `text`, `audio_path`, `transcript`, `status` (open/resolved), `resolved_in_version`, `author_id` |
| `recording_takes` | nova | `episode_id`, `version`, `section_key`, `take_no`, `audio_path`, `duration_s`, `peak_db`, `is_current` |
| `child_progress` | nova | `child_id`, `world_template_id`, `next_number`, `last_episode_id` |
| `stories` | postane dostava | `child_id`, `episode_id`, `is_repeat`; besedilo in zvok so v `episodes` |
| `children` | sprememba | brez `grammatical_gender` in `name_forms` |

## Stroški WhatsAppa na otroka

Kategorija predloge odloča o ekonomiki: kot Utility WhatsApp pobere okoli 12 % naročnine 4,99 €, kot Marketing okoli polovico. Slovenija je v trgu „Rest of Central & Eastern Europe“; od 1. 10. 2026 so plačljiva tudi sporočila v 24-urnem oknu ([Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages.md), [cene](https://sleekflow.io/blog/whatsapp-business-price)).

| Postavka | Cena na sporočilo (USD) | Na otroka na mesec (30 večerov) |
| --- | --- | --- |
| Dnevna predloga kot Utility | 0,0212 | 0,64 |
| Dnevna predloga kot Marketing | 0,0860 | 2,58 |
| „Pošlji kot zvok“ (servisno sporočilo) | 0,0212 | 0,21 pri 10 uporabah |
| Onboarding (3–4 servisna sporočila, enkratno) | 0,0212 | 0,06–0,08 enkratno |

Posledice za dizajn: onboarding je čim krajši; ne pošiljamo potrditev, ki niso nujne; na prosta sporočila odgovorimo enkrat. Onboarding iz oglasa „Click to WhatsApp“ je za dostavo brezplačen v oknu brezplačne vstopne točke, zato je to priporočen kanal za pridobivanje. Stroške AI (osnutki, prepis nareka) izmerimo v fazi 8 in jih dodamo sem; TTS v v2.1 ni več potreben.

## Analitika in metrike

Glavna metrika je **število večerov s poslušano pravljico na aktivnega otroka na teden** (cilj beta: vsaj 3). Poslušano pomeni dosegel 50 % v predvajalniku ali zahteval zvok v WhatsApp (približek, ker predvajanja v WhatsAppu ne vidimo).

| Dogodek | Vir | Lastnosti |
| --- | --- | --- |
| `wa_first_message` | strežnik | vir (UTM), ura |
| `onboarding_step_completed` | strežnik | vir in svet iz besedila, čas do privolitve, št. napak |
| `consent_granted` / `consent_declined` | strežnik | verzija besedila |
| `story_delivered` | strežnik (status webhook) | vrsta (regular/pilot/fallback), zamik od ure |
| `audio_requested` | strežnik | epizoda |
| `player_opened`, `play_started`, `progress_25/50/75`, `play_completed` | predvajalnik | epizoda, starostna skupina, svet (brez imena) |
| `feedback_submitted` | predvajalnik / WhatsApp | ocena, razlogi |
| `command_used` | strežnik | STOP, PAVZA, PRESKOČI, URA, MENI … |
| `story_check_failed` | strežnik | razlog, poskus |

| Metrika | Cilj beta | Kje jo vidiš |
| --- | --- | --- |
| Privolitev / prvo sporočilo | ≥ 80 % | PostHog lijak |
| Čas do prve pravljice (mediana) | < 30 s | PostHog |
| Uspešna dostava | ≥ 99 % načrtovanih | Admin Pregled |
| Poslušani večeri na otroka na teden | ≥ 3 | Admin Pregled |
| Aktivni v 2. tednu | ≥ 8 od 10–15 družin | Admin |
| 👎 na pravljico | < 10 % | Admin Vrsta za pregled |
| STOP v prvem tednu | < 20 % | PostHog |
| Padci checkerja na prvi poskus | < 15 % | Admin Stroški/Opravila |

PostHog teče brez piškotkov in brez osebnih podatkov; identiteta je `child_id` hash.

## Sprejemni kriteriji

Funkcija je končana, ko so vsi njeni kriteriji preverjeni z avtomatskim testom (A) ali ročnim testom na pravem telefonu (R).

**Onboarding**

- [ ] (A) Od prvega sporočila do prve pravljice je natanko en tap; srečna pot pošlje največ 4 odhodna sporočila.
- [ ] (A) Vsa besedila gumbov ≤ 20 znakov, vrstic ≤ 24, opisov ≤ 72, nog ≤ 60 (test nad vsemi nizi).
- [ ] (A) Spolno odvisne besede se pravilno izpišejo za `f`, `m`, `n` in brez imena.
- [ ] (A) Dotik starega gumba pošlje trenutni korak, ne spremeni podatkov.
- [ ] (A) Privolitev shrani besedilo, verzijo, čas in `wamid`.
- [ ] (R) Prva pravljica pride v manj kot 5 minutah po privolitvi.
- [ ] (A) »Začni: {svet}« izbere svet in ga omeni v pozdravu; neznano ime sveta uporabi privzetega.
- [ ] (A) Druga tema in Druga ura delujeta iz koraka 4, iz večernega sporočila in iz MENIja; sprememba sveta zamenja še neposlano nocojšnjo epizodo.
- [ ] (A) Onboarding ne vpraša za ime; ime se vnese samo v MENIju (Ime otroka), brez imena sporočilo uporabi „malček“. Besedila za starše (WhatsApp, spletna stran, predvajalnik) ne omenjajo AI.

**Dostava**

- [ ] (A) Simuliran dan s 50 otroki: vsak veljaven otrok dobi natanko eno predlogo, čas ± 1 min.
- [ ] (A) STOP 1 minuto pred dostavo prepreči pošiljanje.
- [ ] (A) Prehod na poletni in zimski čas ne premakne ure dostave.
- [ ] (R) Predloga z obema gumboma se pravilno prikaže na Androidu in iOS.
- [ ] (R) „Pošlji kot zvok“ dostavi MP3, ki se predvaja v WhatsAppu.

**Pravljice**

- [ ] (A) Checker zavrne vseh 20 pripravljenih slabih primerov (nasilje, posnemljiva nevarnost, napačen sklon imena, angleške besede).
- [ ] (A) Dolžina zvoka je v razponu za starost pri 30 testnih pravljicah.
- [ ] (A) Nova epizoda ne protislovi nobenemu zaklenjenemu dejstvu kanona (10 testnih svetov).
- [ ] (R) Lastnik posluša 10 pravljic in nobena ne zveni robotsko ali napačno izgovori imena likov.

**Predvajalnik**

- [ ] (A) Tuj, potekel ali izmišljen žeton vrne stran „Povezava je potekla“ brez podatkov o otroku.
- [ ] (A) Lighthouse mobile: Performance ≥ 90, Accessibility ≥ 95.
- [ ] (R) Zvok teče naprej z ugasnjenim zaslonom v vgrajenem brskalniku WhatsAppa.

**Admin**

- [ ] (A) Urejanje odobrene pravljice jo vrne v `needs_review` in označi zvok kot neaktualen.
- [ ] (A) Testna pravljica se nikoli ne pošlje (test nad dostavnim jobom).
- [ ] (A) Prikaz polne številke se zapiše v revizijsko sled.
- [ ] (R) Lastnik odobri pravljico iz Vrste za pregled na telefonu v manj kot 1 minuti.

**Ustvarjanje in snemanje (v2.1)**

- [ ] (R) 30 s slovenskega nareka se prepiše v polje v manj kot 10 s.
- [ ] (A) Osnutek ima 6 odsekov in 450–650 besed.
- [ ] (A) „Upoštevaj komentarje“ spremeni samo odseke z odprtimi komentarji in jih razreši.
- [ ] (A) Sprememba besedila po odobritvi vrne osnutek v pregled in označi posnetek tega odseka kot neaktualen.
- [ ] (R) Pavza in nadaljevanje v studiu ne ustvarita slišnega klika ali vrzeli.
- [ ] (R) Zaprt zavihek med snemanjem ne izgubi že posnetih odsekov.
- [ ] (A) Otrok nikoli ne dobi iste epizode dvakrat, razen označene ponovitve.
- [ ] (A) Privzeti svet in seznam »Druga tema« vsebujeta samo svetove z zalogo vsaj 14 objavljenih epizod.

## Odprta vprašanja

- [ ] Kategorija predloge `pravljica_vecer_v1` pri Meti (Utility ali Marketing) — odloči ekonomiko; preveri se v fazi 8.
- [ ] Ali Meta odobri predlogo z dinamičnim imenom otroka in napovedjo; rezerva je predloga brez napovedi.
- [ ] Kateri slovenski glas starši ocenijo bolje (Petra ali Rok); primerjalni posnetki v fazi 5.
- [ ] Ilustracije naslovnic 8 predlog svetov: kdo jih nariše in s kakšno licenco (potrebne pred beto).
- [ ] Ime domene in uradna številka.
- [ ] Pravni pregled: politika zasebnosti, pogoji, DPIA za podatke otrok, pogodbe z obdelovalci (Supabase, Vercel, Anthropic, Microsoft, Meta, PostHog, Sentry).
- [ ] Ali v beti pošiljamo pravljice tudi ob vikendih ob drugi uri (npr. kasneje) — nastavitev je pripravljena (`active_days`), privzeto vsak dan isto.

## Viri

- [Meta: interaktivni seznami (omejitve znakov)](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-list-messages)
- [Meta: interaktivni gumbi](https://developers.facebook.com/docs/whatsapp/guides/interactive-messages/)
- [Meta: zvočna sporočila in formati](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/audio-messages)
- [Meta: cene in kategorije predlog](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md)
- [Meta: zaračunavanje servisnih sporočil od 1. 10. 2026](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages.md)
- [360dialog: pravila združevanja gumbov v predlogah](https://docs.360dialog.com/docs/waba-messaging/template-messaging/template-elements)
- [SleekFlow: cene po trgih od 1. 10. 2026](https://sleekflow.io/blog/whatsapp-business-price)
