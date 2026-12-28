import { getWebParent } from "@/modules/web/service";
import { getSystemCtx } from "@/server/system";
import { readWebKey, setWebParent } from "@/server/web-session";

export const dynamic = "force-dynamic";

/** Osebna povezava: odpre jo ikona na začetnem zaslonu ali druga naprava družine. */
export async function GET(request: Request) {
  const { deps } = await getSystemCtx();
  const parent = await getWebParent(deps, readWebKey(new URL(request.url).searchParams.get("k")));
  if (parent) await setWebParent(parent.id);
  return new Response(null, {
    status: 303,
    headers: {
      location: "/poslusaj",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex",
      "cache-control": "no-store",
    },
  });
}
