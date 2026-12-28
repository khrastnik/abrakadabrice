import { createHash, randomBytes } from "node:crypto";
import { isWebParent, type Parent } from "./types";

/** „040 123 456“, „+386 40 123 456“, „0038640123456“ → „+38640123456“; neveljavno → null. */
export function normalizePhone(input: string, defaultCountry = "386"): string | null {
  let s = input.replace(/[\s\-().]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (s.startsWith("0")) s = `+${defaultCountry}${s.slice(1)}`;
  if (!s.startsWith("+")) s = `+${s}`;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

export function hashPhone(e164: string, pepper: string): string {
  return createHash("sha256").update(`${pepper}:${e164}`).digest("hex");
}

/** +386 •• ••• 4521 (PRD: Družine). */
export function maskPhone(e164: string | null): string {
  if (!e164) return "—";
  return `${e164.slice(0, 4)} •• ••• ${e164.slice(-4)}`;
}

/** Oznaka starša v adminu: številka ali spletna aplikacija. */
export function parentLabel(p: Pick<Parent, "phoneE164" | "source"> | null | undefined): string {
  return p && isWebParent(p) ? "Spletna aplikacija" : maskPhone(p?.phoneE164 ?? null);
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** 22 naključnih znakov (~128 bitov) za povezavo do predvajalnika (PRD: Predvajalnik). */
export function newPlayerToken(): string {
  const bytes = randomBytes(22);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
