import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getEnv } from "@/config/env";

export async function createServerSupabase() {
  const env = getEnv();
  if (!env.supabaseUrl || !env.supabaseAnonKey) throw new Error("Supabase ni nastavljen");
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Klic iz Server Componenta: piškotke osveži middleware.
        }
      },
    },
  });
}
