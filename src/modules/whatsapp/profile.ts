/**
 * Poslovni profil in ukazi, ki jih WhatsApp pokaže v klepetu. Ukazi so najbližji stalnemu
 * meniju: seznam se odpre, ko starš vpiše »/«. Emoji v ukazih niso dovoljeni.
 */
export const PROFILE_LIMITS = {
  about: 139,
  description: 512,
  commandName: 32,
  commandHint: 256,
  prompt: 80,
};

export const PROFILE_PICTURE = "/whatsapp-profile.png";

export function businessProfile(siteUrl: string) {
  const base = siteUrl.replace(/\/+$/, "");
  return {
    about: "Vsak večer nova zvočna pravljica za lahko noč",
    description:
      "Vsak večer ti pošljemo novo petminutno pravljico v slovenščini, posneto z živim glasom. Za otroke od 3 do 7 let. Napiši MENI za nastavitve, POSLUŠAJ za današnjo pravljico ali STOP za odjavo.",
    websites: [`${base}/landing`, `${base}/zasebnost`],
  };
}

/** Imena brez šumnikov; pogovorni avtomat jih razume enako kot besede brez poševnice. */
export const COMMANDS = [
  { command_name: "meni", command_description: "Vse nastavitve na enem mestu" },
  {
    command_name: "poslusaj",
    command_description: "Današnja pravljica takoj, brez čakanja na uro",
  },
  { command_name: "zvok", command_description: "Zadnja pravljica kot zvok v klepetu" },
  { command_name: "ura", command_description: "Spremeni uro večerne pravljice" },
  { command_name: "preskoci", command_description: "Nocoj brez pravljice" },
  { command_name: "premor", command_description: "Ustavi pravljice za nekaj dni" },
  { command_name: "pomoc", command_description: "Pomoč in kontakt" },
  { command_name: "stop", command_description: "Odjava od vseh sporočil" },
];

/** Predlog, ki ga nov starš vidi v praznem klepetu in ga pošlje z enim tapom. */
export const PROMPTS = ["Živjo Abrakadabrica"];
