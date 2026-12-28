import type { Metadata, Viewport } from "next";
import "@fontsource/baloo-2/700.css";
import "@fontsource/baloo-2/800.css";
import "../../parents.css";
import { getEnv } from "@/config/env";
import { whatsappLink } from "@/modules/whatsapp/link";
import { getSystemCtx } from "@/server/system";
import { resolvePlayerToken } from "@/modules/families/player";
import { Player } from "./player";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pravljica · Abrakadabrica", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#1e1a4d", viewportFit: "cover" };

function Notice({
  title,
  children,
  href,
  action,
}: {
  title: string;
  children: string;
  href: string;
  action: string;
}) {
  return (
    <main className="np">
      <div className="player" style={{ paddingTop: 80 }}>
        <h1 className="player-title">{title}</h1>
        <p className="player-sub" style={{ maxWidth: 320 }}>
          {children}
        </p>
        <a
          className="cta"
          href={href}
          style={{ display: "inline-grid", placeItems: "center", textDecoration: "none" }}
        >
          {action}
        </a>
      </div>
    </main>
  );
}

export default async function PlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ s?: string | string[] }>;
}) {
  const { token } = await params;
  const { s } = await searchParams;
  const storyId = typeof s === "string" ? s : null;
  let data = null;
  try {
    const ctx = await getSystemCtx();
    data = await resolvePlayerToken(ctx.repo, ctx.families, token, new Date(), storyId);
  } catch (e) {
    // Napaka na naši strani ni potekla povezava.
    console.error("predvajalnik", e);
    return (
      <Notice title="Pravljica se je malo zataknila" href={`/p/${token}`} action="Poskusi znova">
        Počakaj trenutek in poskusi še enkrat.
      </Notice>
    );
  }
  if (!data)
    return (
      <Notice
        title="Ta povezava je potekla"
        href={whatsappLink(getEnv().whatsappNumber)}
        action="Odpri WhatsApp"
      >
        Povezave veljajo 30 dni, da ostanejo pravljice tvojega otroka zasebne. V WhatsAppu pošlji
        pripravljen pozdrav in dobiš novo.
      </Notice>
    );
  const { episode, world, child, recent } = data;
  const name = child?.nickname ?? null;
  const minutes = Math.max(1, Math.round((episode.durationS ?? 300) / 60));
  const subtitle = [
    name ? `Za ${name}` : null,
    world?.name,
    `${minutes} min`,
    episode.narrator ? `pripoveduje ${episode.narrator}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <main className="np">
      <Player
        key={storyId ?? ""}
        token={token}
        storyId={storyId}
        title={episode.title}
        subtitle={subtitle}
        worldName={world?.name ?? ""}
        name={name}
        recent={recent}
      />
    </main>
  );
}
