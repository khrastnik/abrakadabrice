import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getEnv } from "@/config/env";
import { DEV_COOKIE } from "@/server/dev-auth";
import { createServerSupabase } from "@/server/supabase";

export async function POST(request: NextRequest) {
  if (getEnv().backend === "memory") {
    (await cookies()).delete(DEV_COOKIE);
  } else {
    await (await createServerSupabase()).auth.signOut();
  }
  return NextResponse.redirect(new URL("/admin/login", request.url), { status: 303 });
}
