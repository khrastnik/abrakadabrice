import type { WebChild } from "./types";

/** Besedila spletne aplikacije, ki jih potrebuje tudi strežnik. Brez omembe AI. */
export const WEB_CONSENT_VERSION = "web-v1";
/** Uvod na začetnem zaslonu; je tudi del besedila privolitve. */
export const startLead = (time: string) =>
  `Pet minut, posneto z živim glasom. Prvo poslušaj takoj, za vsako naslednjo lahko ob ${time} dobiš obvestilo.`;
export const webConsentText = (time: string) =>
  `${startLead(time)} [Poslušaj prvo pravljico] S tapom sprejmeš politiko zasebnosti.`;

/** Sporočilo prijatelju ob deljenju; povezavo doda telefon. */
export const SHARE_TEXT =
  "Priporočam Abrakadabrico: vsak večer nova pravljica za lahko noč, pet minut, posneta z živim glasom. Prvo lahko poslušata takoj:";

export const hello = (name: string | null) => `Lahko noč, ${name ?? "malček"}!`;

/** Kaj izbrani svet pomeni za otroka: katera pravljica pride in zakaj; prazno, ko je to očitno. */
export function worldNote({ worldName, today, next }: WebChild): string {
  const none = `V svetu »${worldName}« nove pravljice še ni, zato`;
  if (next?.isRepeat) return `Jutri ponovimo »${next.title}«. Nove pravljice še nastajajo.`;
  if (next)
    return next.worldName === worldName
      ? `Jutri pride nova pravljica »${next.title}«.`
      : `${none} jutri pride »${next.title}« iz sveta »${next.worldName}«.`;
  return today?.status === "waiting" && today.worldName !== worldName
    ? `${none} je današnja iz sveta »${today.worldName}«.`
    : "";
}

/** Obvestilo za otroke, ki današnje pravljice še niso začeli. */
export function eveningPush(
  waiting: { id: string; name: string | null; title: string; isRepeat: boolean }[],
): {
  title: string;
  body: string;
  url: string;
} {
  if (waiting.length === 1) {
    const [c] = waiting;
    return {
      title: `${hello(c.name)} 🌙`,
      body: `${c.isRepeat ? "Pravljica" : "Nova pravljica"} te že čaka: »${c.title}«`,
      url: `/app?child=${c.id}`,
    };
  }
  const names = waiting.map((c) => c.name);
  const all = names.every(Boolean) ? `, ${names.slice(0, -1).join(", ")} in ${names.at(-1)}` : "";
  return {
    title: `Lahko noč${all}! 🌙`,
    body: waiting.some((c) => c.isRepeat) ? "Pravljice že čakajo." : "Nove pravljice že čakajo.",
    url: "/app",
  };
}

export const welcomePush = (when: string, time: string) => ({
  title: "Obvestila so vklopljena 🌙",
  body: `Tako te obvestim ${when} ob ${time}.`,
  url: "/app",
});
