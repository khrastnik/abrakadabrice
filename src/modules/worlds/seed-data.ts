import type { WorldInput } from "./types";

/**
 * Trije svetovi za beto (PLAN faza 1). Besedila za WhatsApp: ime ≤ 24, opis ≤ 72.
 * Vir likov in ritualov: docs/prototype/index.html in docs/design/Admin-7-Svetovi.dc.html.
 */
export const SEED_WORLDS: WorldInput[] = [
  {
    slug: "sepetajoci-gozd",
    name: "Šepetajoči gozd",
    description: "Lisička Zvezdana in prijatelji iz tihega gozda",
    status: "onboarding",
    setting:
      "Star, topel gozd s potokom, votlo bukvijo in jaso, kjer kresnice prižigajo luči. Nihče ni hudoben.",
    hero: {
      name: "Zvezdana",
      kind: "lisička",
      trait: "radovedna, nežna",
      flaw: "včasih prehitro steče naprej",
    },
    characters: [
      { name: "Zvezdana", kind: "lisička", trait: "radovedna, nežna" },
      { name: "Bor", kind: "ježek", trait: "malo boječ, zvest" },
      { name: "Mila", kind: "kresnička", trait: "vesela, sveti z lučko" },
      { name: "Modrica", kind: "sova", trait: "modra, z zvončkom kliče zvezde" },
    ],
    places: ["votla bukev", "potok", "jasa s kresnicami", "stara korenina"],
    ritual:
      "Zvezdana se zvije v klobčič, skozi luknjo v deblu pogleda prvo zvezdo in zašepeta: »Lahko noč tudi tebi, ki poslušaš.« In gozd zaspi.",
    aiRules:
      "Gozd je varen in topel. Nihče ni hudoben, težave so majhne in se rešijo s prijaznostjo. Vsaka epizoda se konča z umirjanjem in ritualom za lahko noč.",
    forbidden: ["lovci", "požar", "izgubljeni starši"],
    narrators: [],
  },
  {
    slug: "zmajev-dol",
    name: "Zmajev dol",
    description: "Mali zmaj Iskra se uči leteti in pomagati prijateljem",
    status: "onboarding",
    setting:
      "Zelen dol med mehkimi hribi, tople skale, slap in travnik z regratom. Zmaji so prijazni in ne bruhajo ognja na nikogar.",
    hero: {
      name: "Iskra",
      kind: "zmajček",
      trait: "pogumen, igriv",
      flaw: "še ne zna dobro leteti",
    },
    characters: [
      { name: "Iskra", kind: "zmajček", trait: "pogumen, igriv" },
      { name: "Modrica", kind: "sova", trait: "modra, potrpežljiva" },
      { name: "Tine", kind: "polž", trait: "počasen, prijazen, šaljiv" },
    ],
    places: ["topla skala", "slap", "regratov travnik", "hrib z oblaki"],
    ritual:
      "Iskra se zvije okoli tople skale in iz nosnic spusti droben oblaček v obliki zvezde. »Lahko noč tudi tebi, ki poslušaš,« zašepeta in zapre oči.",
    aiRules:
      "Ogenj nikoli ni nevaren in ga nihče ne prižiga; Iskra spušča samo tople oblačke. Letenje se uči počasi in varno, z odraslim prijateljem ob sebi.",
    forbidden: ["ogenj, ki gori", "padci z višine", "boj"],
    narrators: [],
  },
  {
    slug: "zvezdni-vlakec",
    name: "Zvezdni vlakec",
    description: "Vlakec med planeti, ki vsak večer pelje do sanj",
    status: "onboarding",
    setting:
      "Majhen modri vlakec, ki tiho drsi po tirih iz zvezdnega prahu med prijaznimi planeti in lunami.",
    hero: {
      name: "Luna",
      kind: "sprevodnica",
      trait: "skrbna, radovedna",
      flaw: "rada vse naredi sama",
    },
    characters: [
      { name: "Luna", kind: "sprevodnica", trait: "skrbna, radovedna" },
      { name: "Bip", kind: "robotek", trait: "vesel, brenči" },
      { name: "Kometa", kind: "mačka", trait: "zaspana, mehka" },
    ],
    places: ["zvezdni peron", "planet iz marmelade", "tiha luna", "vagon z odejami"],
    ritual:
      "Luna ugasne velike luči in pusti prižgano le eno majhno. »Naslednja postaja: sanje. Lahko noč tudi tebi, ki poslušaš,« reče.",
    aiRules:
      "Vesolje je mirno in prijazno, brez nevarnih nesreč. Vlakec vedno varno pripelje domov. Planeti so domišljijski, brez zapletene znanosti.",
    forbidden: ["nesreče", "izguba v vesolju", "pošasti"],
    narrators: [],
  },
];
