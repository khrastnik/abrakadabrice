/**
 * Celozaslonski način predvajalnika. Android in iPad ga podpirata za celo stran;
 * Safari na iPhonu samo za <video> (WebKit 206854), zato tam ostane razporeditev čez vidni del strani.
 */
type Root = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type Doc = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

export const FULLSCREEN_EVENTS = ["fullscreenchange", "webkitfullscreenchange"] as const;

export function canFullscreen(doc: Document): boolean {
  const d = doc as Doc;
  const root = d.documentElement as Root;
  return Boolean(
    (d.fullscreenEnabled && root.requestFullscreen) ||
    (d.webkitFullscreenEnabled && root.webkitRequestFullscreen),
  );
}

export function isFullscreen(doc: Document): boolean {
  const d = doc as Doc;
  return Boolean(d.fullscreenElement ?? d.webkitFullscreenElement);
}

/** Vrne false, če brskalnik zahtevo zavrne. Klicati neposredno iz dotika. */
export async function enterFullscreen(doc: Document): Promise<boolean> {
  if (!canFullscreen(doc)) return false;
  const root = doc.documentElement as Root;
  try {
    if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: "hide" });
    else await root.webkitRequestFullscreen?.();
    return true;
  } catch {
    return false;
  }
}

export async function exitFullscreen(doc: Document): Promise<void> {
  if (!isFullscreen(doc)) return;
  const d = doc as Doc;
  try {
    if (d.exitFullscreen) await d.exitFullscreen();
    else await d.webkitExitFullscreen?.();
  } catch {
    /* brskalnik je medtem že zaprl celozaslonski način */
  }
}
