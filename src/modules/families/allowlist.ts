import { normalizePhone } from "./phone";

/**
 * Seznam testnih številk za simuliran WhatsApp (DECISIONS #31). Dokler ni prave integracije z
 * Meto (ki številko preveri sama), lahko simulacijo odpre samo številka s seznama.
 * Prazen seznam pomeni odprto (lokalni razvoj in e2e).
 */
export function parseAllowlist(text: string): { phones: string[]; invalid: string[] } {
  const phones: string[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const item = raw.trim();
    if (!item) continue;
    const p = normalizePhone(item);
    if (!p) invalid.push(item);
    else if (!phones.includes(p)) phones.push(p);
  }
  return { phones, invalid };
}

export function isAllowedForSim(phoneE164: string, allowlist: string[]): boolean {
  return allowlist.length === 0 || allowlist.includes(phoneE164);
}
