import { NextResponse, type NextRequest } from "next/server";
import { getAdminCtx } from "@/server/context";
import type { Bucket } from "@/modules/repo";

export const dynamic = "force-dynamic";

const BUCKETS: Bucket[] = ["episode-audio", "takes", "covers"];

/** Prenos datoteke za admin (memory način; v Supabase načinu se uporabljajo podpisani URL-ji). */
export async function GET(request: NextRequest) {
  const ctx = await getAdminCtx();
  const bucket = request.nextUrl.searchParams.get("bucket") as Bucket;
  const path = request.nextUrl.searchParams.get("path") ?? "";
  if (!BUCKETS.includes(bucket) || !path) {
    return NextResponse.json({ error: "Napačna zahteva" }, { status: 400 });
  }
  if (ctx.env.backend !== "memory") {
    return NextResponse.redirect(await ctx.storage.signedUrl(bucket, path, 3600));
  }
  const file = await ctx.storage.download(bucket, path);
  if (!file) return NextResponse.json({ error: "Ni datoteke" }, { status: 404 });
  return new NextResponse(file.data, {
    headers: { "content-type": file.contentType, "cache-control": "private, max-age=60" },
  });
}
