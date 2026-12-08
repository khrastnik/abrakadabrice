export type AppSettings = {
  narrators: string[];
  defaultDeliveryTime: string; // HH:MM, Europe/Ljubljana
  betaMode: boolean;
  betaIgnoreTrial: boolean;
  teleprompterWpm: number;
  /** Najmanjša zaloga objavljenih epizod, da je svet privzet ali v seznamu Druga tema (PRD: 14). */
  minWorldStock: number;
};

export const DEFAULT_SETTINGS: AppSettings = {
  narrators: [],
  defaultDeliveryTime: "19:30",
  betaMode: true,
  betaIgnoreTrial: true,
  teleprompterWpm: 110,
  minWorldStock: 14,
};
