import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getEnv } from "@/config/env";
import { DEV_COOKIE, verifyDevSession } from "./dev-auth";
import { createServerSupabase } from "./supabase";

export type Admin = { email: string };

export function isAllowedAdminEmail(email: string, allowed: string[]): boolean {
  return allowed.length > 0 && allowed.includes(email.trim().toLowerCase());
}

export async function getAdmin(): Promise<Admin | null> {
  const env = getEnv();
  if (env.backend === "memory") {
    const store = await cookies();
    const email = verifyDevSession(store.get(DEV_COOKIE)?.value, env.devAuthSecret);
    return email && isAllowedAdminEmail(email, env.adminEmails) ? { email } : null;
  }
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase();
  return email && isAllowedAdminEmail(email, env.adminEmails) ? { email } : null;
}

export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
