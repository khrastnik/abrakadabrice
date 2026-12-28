import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Osebni ključ starša v spletni aplikaciji: piškotek in začetni naslov ikone na telefonu.
 * iPhone ikoni ne da piškotkov iz Safarija, zato mora ključ priti prek naslova.
 */
const mac = (secret: string, id: string) =>
  createHmac("sha256", secret).update(`web:${id}`).digest("base64url");

export const signWebKey = (secret: string, parentId: string) =>
  `${parentId}.${mac(secret, parentId)}`;

export function verifyWebKey(secret: string, value: string | null | undefined): string | null {
  const [id, sig, ...rest] = (value ?? "").split(".");
  if (!id || !sig || rest.length) return null;
  const given = Buffer.from(sig);
  const expected = Buffer.from(mac(secret, id));
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
}
