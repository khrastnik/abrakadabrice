# Design

Živ design (urejanje, komentarji): [Abrakadabrica – UI/UX design](https://claude.ai/artifact/HXkHer31QeufR4RVoyxHGH)
Klikljiv prototip: [claude.ai](https://claude.ai/artifact/F4B5jZ7cAPbogQqGcAoHAx), lokalna kopija v `docs/prototype/index.html`.

Datoteke v `docs/design/` so izvoz zaslonov (HTML z vgrajenimi slogi). Uporabi jih kot referenco za barve, razmike, besedila in postavitev; `support.js`, ki ga omenjajo, ni potreben za branje.

## Zasloni

| Datoteka | Kaj prikazuje |
|---|---|
| `Main.dc.html` | Vizualni sistem: barve, pisave, gumbi, ikone |
| `WA-1-Zacetek.dc.html` | Pozdrav = privolitev, en tap »Da, začni« |
| `WA-2-Prva-pravljica.dc.html` | Prva pravljica takoj, nato Druga tema / Druga ura |
| `WA-3-Druga-tema.dc.html` | Seznam svetov po tapu Druga tema |
| `WA-4-S-spletne-strani.dc.html` | Začetek s spletne strani z izbranim svetom (»Začni: {svet}«) |
| `WA-5-Vecer.dc.html` | Večerna predloga in »Pošlji kot zvok« |
| `WA-6-Meni.dc.html` | MENI (10 vrstic) |
| `Player.dc.html`, `Player-stanja.dc.html` | Predvajalnik v nočnem načinu in njegova stanja |
| `Landing-Namizje.dc.html`, `Landing-Telefon.dc.html` | Spletna stran v stilu slikanice (najprej telefon) |
| `Admin-1-Pregled.dc.html` | Pregled z zalogo po svetovih |
| `Admin-2-Ustvari.dc.html` | Ustvari pravljico z narekom |
| `Admin-3-Pravljice.dc.html` | Knjižnica epizod |
| `Admin-4-Osnutek.dc.html` | Pregled osnutka s komentarji (tudi zvočnimi) |
| `Admin-5-Studio.dc.html` | Studio: teleprompter in snemanje po odsekih |
| `Admin-6-Studio-objava.dc.html` | Poslušanje odsekov in objava |
| `Admin-7-Svetovi.dc.html` | Svetovi: pravila za AI, liki, predloga sporočila |
| `Admin-8-Druzina.dc.html` | Detajl družine |

## Barve in pisave

- Starši (WhatsApp ovoj, predvajalnik, spletna stran): nočno indigo `#1E1A4D`, luna `#F6C96B`, smetana `#FFF4E0`, sivka `#B9B2F0`, rdečica `#FF9E8A`; pisavi Baloo 2 (naslovi) in Nunito.
- Admin: svetla podlaga `#F6F5F2`, besedilo `#1D1B26`, primarna `#4A3FD0`; pisava Inter.
