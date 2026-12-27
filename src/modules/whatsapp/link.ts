/** Pripravljen pozdrav; prvo sporočilo neznane številke začne onboarding (PRD: Vstop). */
export const GREETING = "Živjo Abrakadabrica ✨";

export const startText = (worldName?: string | null) =>
  worldName ? `Začni: ${worldName}` : GREETING;

/** Povezava, ki odpre klepet z že napisanim pozdravom. Številka: samo števke z državno kodo. */
export const whatsappLink = (number: string, worldName?: string | null) =>
  `https://wa.me/${number}?text=${encodeURIComponent(startText(worldName))}`;
