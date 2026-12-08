import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getEnv } from "@/config/env";

/**
 * Seja simuliranega WhatsAppa: podpisan piškotek z ID-jem starša.
 * Preverjanje številke (2FA) pride pozneje; do takrat obstoječe številke ne odpre nihče drug.
 */
export const CHAT_COOKIE = "abk_chat";

function secret(): string {
  const s = getEnv().chatSecret;
  if (!s) throw new Error("ABK_CHAT_SECRET ni nastavljen");
  return s;
}

export function signChat(parentId: string): string {
  const mac = createHmac("sha256", secret()).update(parentId).digest("base64url");
  return `${parentId}.${mac}`;
}

export function verifyChat(value: string | undefined): string | null {
  if (!value) return null;
  const i = value.lastIndexOf(".");
  if (i < 0) return null;
  const id = value.slice(0, i);
  const mac = Buffer.from(value.slice(i + 1));
  const expected = Buffer.from(createHmac("sha256", secret()).update(id).digest("base64url"));
  return mac.length === expected.length && timingSafeEqual(mac, expected) ? id : null;
}

export async function getChatParentId(): Promise<string | null> {
  return verifyChat((await cookies()).get(CHAT_COOKIE)?.value);
}

export async function setChatParent(parentId: string) {
  (await cookies()).set(CHAT_COOKIE, signChat(parentId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 180,
  });
}

export async function clearChat() {
  (await cookies()).delete(CHAT_COOKIE);
}
