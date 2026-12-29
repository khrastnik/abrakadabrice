import type { Metadata, Viewport } from "next";
import "@fontsource/baloo-2/700.css";
import "@fontsource/baloo-2/800.css";
import "@fontsource/nunito/400.css";
import "../parents.css";
import "./web.css";
import { getEnv } from "@/config/env";
import { getStart, getWebParent, getWebState, readOnce } from "@/modules/web/service";
import type { WebStart, WebState } from "@/modules/web/types";
import { getSystemCtx } from "@/server/system";
import { getWebParentId, webKey } from "@/server/web-session";
import { WebApp } from "./web-app";

export const dynamic = "force-dynamic";

export const viewport: Viewport = { themeColor: "#1f1a55", viewportFit: "cover" };

export async function generateMetadata(): Promise<Metadata> {
  const id = await getWebParentId().catch(() => null);
  const { siteUrl } = getEnv();
  const description = "Pet minut, posneto z živim glasom. Prvo poslušaj takoj, brez prijave.";
  return {
    title: "Poslušaj v brskalniku · Abrakadabrica",
    description: "Vsak večer nova pravljica za lahko noč. Pet minut, posneto z živim glasom.",
    metadataBase: siteUrl ? new URL(siteUrl) : undefined,
    // Predogled povezave, ki jo starš pošlje prijatelju
    openGraph: {
      title: "Abrakadabrica · Vsak večer nova pravljica za lahko noč",
      description,
      locale: "sl_SI",
      type: "website",
      images: ["/whatsapp-profile.png"],
    },
    manifest: `/app/manifest${id ? `?k=${encodeURIComponent(webKey(id))}` : ""}`,
    appleWebApp: { capable: true, title: "Abrakadabrica", statusBarStyle: "default" },
    icons: { apple: "/icons/app-180.png" },
  };
}

type Initial = { state: WebState | null; start: WebStart; time: string; pushKey: string };

async function load(world: string | null): Promise<Initial | null> {
  try {
    const ctx = await getSystemCtx();
    const repo = readOnce(ctx.repo);
    const deps = { ...ctx.deps, repo };
    const { push } = ctx;
    const parent = await getWebParent(deps, await getWebParentId());
    const [state, start, settings, pushKey] = await Promise.all([
      parent ? getWebState(deps, parent, webKey(parent.id)) : null,
      parent ? [] : getStart(repo, world),
      repo.settings.get(),
      // Brez ključa delujejo pravljice naprej, le obvestil ni mogoče vklopiti.
      push.publicKey().catch((e) => {
        console.error("app: ključ za obvestila", e);
        return "";
      }),
    ]);
    return {
      state,
      start,
      time: settings.defaultDeliveryTime,
      pushKey,
    };
  } catch (e) {
    console.error("app", e);
    return null;
  }
}

export default async function WebPage({
  searchParams,
}: {
  searchParams: Promise<{
    child?: string | string[];
    step?: string | string[];
    world?: string | string[];
  }>;
}) {
  const { child, step, world } = await searchParams;
  const initial = await load(typeof world === "string" ? world : null);
  return (
    <main className="np webapp">
      {initial ? (
        <WebApp
          initial={initial.state}
          start={initial.start}
          defaultTime={initial.time}
          pushKey={initial.pushKey}
          openChild={typeof child === "string" ? child : null}
          openStep={step === "icon" || step === "install" ? step : null}
        />
      ) : (
        <div className="w-plain">
          <h1>Pravljica se je malo zataknila</h1>
          <p className="w-lead">Počakaj trenutek in osveži stran.</p>
          <a className="w-pill" href="/app">
            Poskusi znova
          </a>
        </div>
      )}
    </main>
  );
}
