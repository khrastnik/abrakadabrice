import { SPEAK_MODEL } from "./voice-models";

/**
 * Obdelani posnetki v predpomnilniku brskalnika (16-bitni vzorci): obdelava traja več minut, zato
 * je osvežitev strani ne sme izničiti. Hrani zadnjih 30 odsekov.
 */
const STORE = "abk-studio-voice";
const LIMIT = 30;
const urlOf = (key: string) =>
  `/studio-voice/${SPEAK_MODEL.sha256.slice(0, 12)}/${encodeURIComponent(key)}`;

export async function savedVoice(key: string, length: number): Promise<Float32Array | null> {
  try {
    const hit = await (await caches.open(STORE)).match(urlOf(key));
    if (!hit) return null;
    const pcm = new Int16Array(await hit.arrayBuffer());
    return pcm.length === length ? Float32Array.from(pcm, (v) => v / 32767) : null;
  } catch {
    return null;
  }
}

export async function saveVoice(key: string, samples: Float32Array): Promise<void> {
  try {
    const store = await caches.open(STORE);
    const pcm = Int16Array.from(samples, (v) => Math.round(32767 * Math.max(-1, Math.min(1, v))));
    await store.put(urlOf(key), new Response(pcm));
    const keys = await store.keys();
    for (const old of keys.slice(0, Math.max(0, keys.length - LIMIT))) await store.delete(old);
  } catch {
    // Brez prostora: naslednjič se obdela znova.
  }
}
