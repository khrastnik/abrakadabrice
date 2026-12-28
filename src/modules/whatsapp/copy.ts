import { CONTACT_EMAIL } from "../../config/contact";

/**
 * Besedila za starše (PRD: WhatsApp onboarding, Meni in ukazi, Dnevno sporočilo).
 * Pravila: brez omembe AI, ton „ti“, največ en emoji v besedilu, omejitve dolžine WhatsAppa.
 */
export const CONSENT_VERSION = "wa-v2.4";

export const BTN = {
  consentYes: { id: "consent:v1:yes", title: "Da, začni ✨" },
  howItWorks: { id: "consent:v1:how", title: "Kako deluje?" },
  otherTheme: { id: "menu:theme", title: "Druga tema" },
  otherTime: { id: "menu:time", title: "Druga ura" },
  sendAudio: { id: "story:audio", title: "Pošlji kot zvok" },
  restartYes: { id: "restart:v1:yes", title: "Da, nadaljuj" },
  restartFresh: { id: "restart:v1:fresh", title: "Začniva znova" },
  pause3: { id: "pause:3", title: "3 dni" },
  pause7: { id: "pause:7", title: "7 dni" },
  pauseUntil: { id: "pause:until", title: "Do preklica" },
  deleteYes: { id: "delete:yes", title: "Da, izbriši vse" },
  deleteNo: { id: "delete:no", title: "Prekliči" },
  menu: { id: "menu:open", title: "☰ Meni" },
  listen: { id: "menu:listen", title: "Poslušaj zdaj" },
  resume: { id: "resume:now", title: "Nadaljuj" },
  stopNow: { id: "menu:stop", title: "Odjavi me" },
  pause: { id: "menu:pause", title: "Premor" },
  startAgain: { id: "start:again", title: "Začni znova" },
} as const;

export const FOOTER_STOP = "Ustaviš z besedo STOP";
/** Nagovor v večernem sporočilu, dokler starš ne doda imena. */
export const NO_NAME = "malček";
export const EVENING_URL_LABEL = "Poslušaj pravljico";
export const FOOTER_EVENING = "Ustavi: STOP · Nastavitve: MENI";

export function greeting(time: string, worldName: string | null, privacyUrl: string): string {
  const world = worldName ? ` iz sveta »${worldName}«` : "";
  return `Živjo! ✨ Sem Abrakadabrica. Vsak večer ob ${time} ti pošljem novo 5-minutno zvočno pravljico${world}, posneto z živim glasom. Temo in uro lahko kadarkoli spremeniš. Podatki: ${privacyUrl}`;
}

export const HOW_IT_WORKS =
  "Vsak večer dobiš povezavo do nove 5-minutne pravljice, ki jo posnamemo sami. Poslušaš jo v brskalniku ali kot zvok v WhatsAppu, brez aplikacije in gesla.";

/** POMOČ pred privolitvijo: ukazi iz HELP takrat še ne delujejo. */
export const HELP_START = `${HOW_IT_WORKS} Vprašanje? Piši nam na ${CONTACT_EMAIL}.`;
export const TAP_TO_START = "Za začetek tapni »Da, začni ✨«. Prvo pravljico pošljem takoj.";

export function firstStory(title: string, teaser: string): string {
  return `🌙 Tvoja prva pravljica: »${title}« ${teaser} Raje poslušaš v WhatsAppu? Napiši ZVOK.`;
}

type Day = "nocoj" | "jutri";
export const NEXT_STORY = (day: Day, time: string) =>
  `Naslednja pravljica pride ${day} ob ${time}.`;

export function step4(day: Day, time: string, worldName: string): string {
  return `${NEXT_STORY(day, time)} Potem vsak večer ob isti uri, iz sveta »${worldName}«. Želiš drugo temo ali uro? Tapni spodaj. Vse ostalo, tudi ime otroka za večerni pozdrav, najdeš v MENIju.`;
}

export const NO_STORY_YET = (time: string, tomorrow = false) =>
  `Prva pravljica še nastaja. Pošljem ti jo ${tomorrow ? "jutri" : "nocoj"} ob ${time}.`;

export function chooseTheme(current: string | null): string {
  return current ? `Zdaj: »${current}«. Izberi drug svet pravljic:` : "Izberi svet pravljic:";
}
export const THEME_CHANGED = (time: string, world: string) =>
  `Odlično ✓ Naslednja pravljica ob ${time} bo že iz sveta »${world}«.`;
export const NO_OTHER_THEMES =
  "Drugi svetovi še nastajajo. Ko bodo pripravljeni, jih najdeš tukaj.";

export const TIMES = [
  "18:30",
  "19:00",
  "19:15",
  "19:30",
  "19:45",
  "20:00",
  "20:15",
  "20:30",
  "21:00",
];
export const chooseTime = (current: string) => `Zdaj prihaja ob ${current}. Izberi novo uro.`;
export const TIME_OTHER_PROMPT = "Napiši uro med 18:00 in 21:30, npr. 19.40.";
/** `tonight` = stara ura, ob kateri nocojšnja še pride, ker je nova že mimo. */
export const TIME_CHANGED = (time: string, fromTomorrow: boolean, tonight: string | null = null) =>
  fromTomorrow
    ? `Velja ✓ Od jutri prihajajo pravljice ob ${time}.${tonight ? ` Nocojšnja pride še ob ${tonight}.` : ""}`
    : `Velja ✓ Od nocoj prihajajo pravljice ob ${time}.`;
export const TIME_INVALID = "Te ure ne razumem. Napiši uro med 18:00 in 21:30, npr. 19.40.";
export const TIME_OUT_OF_RANGE = (time: string) =>
  `Ob ${time} pravljic ne pošiljam. Izberi uro med 18:00 in 21:30, npr. 19.40.`;

/** Nevtralno besedilo brez napovedi zgodbe, da ga Meta uvrsti v Utility (DECISIONS #36). */
export function evening(name: string | null, title: string): string {
  return `Lahko noč, ${name ?? NO_NAME}! 🌙 Naročena pravljica za danes je pripravljena: »${title}«. Odpreš jo s spodnjim gumbom.`;
}

export const MENU_BODY = "Kaj želiš urediti?";
/** Povezava je v besedilu, ker WhatsApp gumba s povezavo ne dovoli skupaj z drugimi gumbi. */
export const LISTEN = (title: string, url: string) => `🎧 Zadnja pravljica »${title}«:\n${url}`;
export const HELLO = "Živjo, lepo, da si tu!";
export const TODAY_WAITING = (time: string | null) =>
  time
    ? `Današnja pravljica pride ob ${time}. Jo želiš že zdaj? Tapni »Poslušaj zdaj«.`
    : "Današnjo pravljico lahko poslušaš takoj. Tapni »Poslušaj zdaj«.";
export const TODAY_COMMAND = "Današnjo pravljico dobiš takoj, če napišeš POSLUŠAJ.";
/** Današnja pravljica na ukaz; `time` = ura večernega sporočila, ki zato odpade. */
export const todayStory = (title: string, teaser: string, time: string | null) =>
  `🌙 Današnja pravljica: »${title}« ${teaser}${time ? ` Ob ${time} je zato ne pošljem še enkrat.` : ""}`;
export const FOOTER_NOW = "Kot zvok: ZVOK · Nastavitve: MENI";
export const MENU_ROWS = (time: string) => [
  { id: "menu:skip", title: "Preskoči nocoj", description: "Nocoj ne pošljem pravljice" },
  { id: "menu:pause", title: "Premor", description: "Ustavim pravljice za nekaj dni" },
  { id: "menu:time", title: "Druga ura", description: `Zdaj: ${time}` },
  { id: "menu:theme", title: "Druga tema", description: "Izberi drug svet pravljic" },
  { id: "menu:name", title: "Ime otroka", description: "Za pozdrav v večernem sporočilu" },
  { id: "menu:addchild", title: "Dodaj otroka", description: "Pravljice za še enega otroka" },
  { id: "menu:feedback", title: "Kako nam gre?", description: "Povej, kaj ti je všeč in kaj ne" },
  { id: "menu:help", title: "Pomoč in kontakt", description: "Pogosta vprašanja in e-pošta" },
  { id: "menu:stop", title: "Odjava", description: "Ustavim vsa sporočila" },
  {
    id: "menu:delete",
    title: "Izbriši podatke",
    description: "Trajno izbrišem profil in pravljice",
  },
];

export const SKIPPED = (time: string) => `Nocoj bo tiho. Jutri spet ob ${time}.`;
export const NOTHING_TO_SKIP = "Nocoj ni načrtovane pravljice.";
export const PAUSE_ASK = "Za koliko časa ustavim pravljice?";
export const PAUSED = (until: string | null) =>
  until
    ? `Premor do ${until}. Potem pravljice spet prihajajo same.`
    : "Premor do preklica. Ko želiš nadaljevati, napiši NADALJUJ.";
export const RESUMED = (day: Day, time: string) => `Lepo ✓ ${NEXT_STORY(day, time)}`;
export const NAME_ASK = "Napiši ime ali vzdevek otroka.";
export const NAME_SAVED = (name: string) => `Hvala! Zvečer: »Lahko noč, ${name}! 🌙 …«`;
export const NAME_INVALID =
  "To ime ne bo delovalo v pravljici. Poskusi z drugim ali napiši MENI za preklic.";
export const INPUT_CANCELLED = "V redu, nič nisem spremenila.";
export const CHILD_ADDED = "Dodala sem še enega otroka.";
export const CHILD_LIMIT = "V beti lahko dodaš do 3 otroke.";
export const FEEDBACK_ASK = "Povej, kaj ti je všeč in kaj ne. Preberemo vsako sporočilo.";
export const FEEDBACK_THANKS = "Hvala za sporočilo! 🌙";
export const HELP = `Pravljice prihajajo vsak večer ob izbrani uri (čas v Ljubljani). MENI odpre nastavitve, ZVOK pošlje pravljico kot zvok, STOP ustavi sporočila. Pišeš nam lahko na ${CONTACT_EMAIL}.`;
export const STOPPED =
  "Odjava je potrjena. Ne bom ti več pošiljala pravljic. Če si premisliš, napiši ZAČNI.";
export const STOP_ASK =
  "Za odjavo tapni »Odjavi me« ali napiši samo STOP. Za nekaj dni lahko izbereš tudi premor.";
export const DELETE_ASK = "Res želiš trajno izbrisati profil in vse pravljice?";
export const DELETED = "Podatki so izbrisani. Hvala, da sta poslušala. 🌙";
export const DELETE_CANCELLED = "Nič nisem izbrisala.";
export const RESTART_ASK = (name: string | null) =>
  `Najdem tvoje prejšnje nastavitve${name ? ` za ${name}` : ""}. Ali želiš, da ti z njimi spet vsak večer pošiljam pravljice?`;
export const NOT_UNDERSTOOD = "Tega nisem razumela 🙂 Prosim, izberi eno od možnosti.";
export const ASK_HELP = "Napiši POMOČ, če se je kaj zataknilo.";
export const FREE_TEXT_THANKS = "Hvala za sporočilo! 🌙 Preberemo prav vsako.";
export const NO_AUDIO = "Zaenkrat ti še nisem poslala pravljice.";
export const STOPPED_INFO = "Pošiljanje je ustavljeno. Želiš spet prejemati pravljice?";
export const HELP_STOPPED = `${STOPPED_INFO} Vprašanje? Piši nam na ${CONTACT_EMAIL}.`;
export const PRICE =
  "V beti so pravljice brezplačne. Pozneje bo naročnina 4,99 € na mesec, ki jo lahko kadarkoli prekličeš.";
export const PRIVACY = (url: string) =>
  `Hranimo samo tvojo številko, nastavitve in po želji ime otroka. Podatki: ${url}`;
export const WHAT_IS =
  "Abrakadabrica ti vsak večer pošlje novo 5-minutno zvočno pravljico za lahko noč. Posnamemo jih sami.";
export const WHO_FOR = "Za koga?";
