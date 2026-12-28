import "server-only";
import { cookies } from "next/headers";
import { getEnv } from "@/config/env";
import { signWebKey, verifyWebKey } from "@/modules/web/key";

/** Seja spletne aplikacije: podpisan ID starša, brez prijave (modules/web/key.ts). */
const WEB_COOKIE = "abk_web";

function secret(): string {
  const s = getEnv().chatSecret;
  if (!s) throw new Error("ABK_CHAT_SECRET ni nastavljen");
  return s;
}

export const webKey = (parentId: string) => signWebKey(secret(), parentId);
export const readWebKey = (key: string | null) => verifyWebKey(secret(), key);

export async function getWebParentId(): Promise<string | null> {
  return readWebKey((await cookies()).get(WEB_COOKIE)?.value ?? null);
}

/** Podaljša se ob vsaki uporabi (Chrome dovoli največ 400 dni). */
export async function setWebParent(parentId: string) {
  (await cookies()).set(WEB_COOKIE, webKey(parentId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 400,
  });
}

export async function clearWebParent() {
  (await cookies()).delete(WEB_COOKIE);
}
