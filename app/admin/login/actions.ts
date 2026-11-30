"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getEnv } from "@/config/env";
import { DEV_COOKIE, signDevSession } from "@/server/dev-auth";
import { isAllowedAdminEmail } from "@/server/auth";
import { createServerSupabase } from "@/server/supabase";

export type LoginState = { error?: string; sent?: boolean };

export async function requestLogin(_: LoginState, form: FormData): Promise<LoginState> {
  const env = getEnv();
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Vpiši veljaven e-mail." };
  if (!isAllowedAdminEmail(email, env.adminEmails)) {
    return { error: "Ta e-mail nima dostopa do admina." };
  }

  if (env.backend === "memory") {
    if (!env.devAuthSecret)
      return { error: "Lokalna prijava ni nastavljena (ABK_DEV_AUTH_SECRET)." };
    const store = await cookies();
    store.set(DEV_COOKIE, signDevSession(email, env.devAuthSecret), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    redirect("/admin");
  }

  const h = await headers();
  const origin =
    env.siteUrl ??
    `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback?next=/admin`, shouldCreateUser: true },
  });
  if (error) return { error: `Pošiljanje ni uspelo: ${error.message}` };
  return { sent: true };
}
