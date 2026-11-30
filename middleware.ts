import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const DEV_COOKIE = "abk_dev_admin";

/**
 * Varuje /admin in /api/admin. Polno preverjanje (seznam ADMIN_EMAILS) je v src/server/auth.ts;
 * middleware osveži Supabase sejo in preusmeri neprijavljene.
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublicAdmin = pathname === "/admin/login";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const memory = process.env.ABK_BACKEND === "memory" || !url || !key;

  let response = NextResponse.next({ request });
  let signedIn = false;

  if (memory) {
    signedIn = Boolean(request.cookies.get(DEV_COOKIE)?.value);
  } else {
    const supabase = createServerClient(url!, key!, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    signedIn = Boolean(data.user);
  }

  if (!signedIn && !isPublicAdmin) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Ni prijave" }, { status: 401 });
    }
    const to = request.nextUrl.clone();
    to.pathname = "/admin/login";
    to.search = "";
    return NextResponse.redirect(to);
  }
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
