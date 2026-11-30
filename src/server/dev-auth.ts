import { createHmac, timingSafeEqual } from "node:crypto";

/** Prijava v memory načinu (DECISIONS #6): piškotek "email.hmac". Nikoli v supabase načinu. */
export const DEV_COOKIE = "abk_dev_admin";

export function signDevSession(email: string, secret: string): string {
  const mac = createHmac("sha256", secret).update(email).digest("base64url");
  return `${Buffer.from(email).toString("base64url")}.${mac}`;
}

export function verifyDevSession(
  value: string | undefined,
  secret: string | undefined,
): string | null {
  if (!value || !secret) return null;
  const [b64, mac] = value.split(".");
  if (!b64 || !mac) return null;
  const email = Buffer.from(b64, "base64url").toString("utf8");
  const expected = createHmac("sha256", secret).update(email).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return email;
}
