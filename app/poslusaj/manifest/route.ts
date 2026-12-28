import { readWebKey } from "@/server/web-session";

export const dynamic = "force-dynamic";

/** Manifest z osebnim začetnim naslovom, ker ikona na iPhonu ne dobi piškotkov iz Safarija. */
export function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("k");
  const valid = readWebKey(key);
  return Response.json(
    {
      id: "/poslusaj",
      name: "Abrakadabrica",
      short_name: "Abrakadabrica",
      description: "Vsak večer nova pravljica za lahko noč.",
      lang: "sl",
      start_url: valid ? `/poslusaj/odpri?k=${encodeURIComponent(key!)}` : "/poslusaj",
      scope: "/poslusaj",
      display: "standalone",
      background_color: "#1f1a55",
      theme_color: "#1f1a55",
      icons: [
        { src: "/icons/app-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/app-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icons/app-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    {
      headers: {
        "content-type": "application/manifest+json",
        "cache-control": "private, no-store",
      },
    },
  );
}
