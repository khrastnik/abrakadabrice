import { businessProfile, COMMANDS, PROFILE_PICTURE, PROMPTS } from "@/modules/whatsapp/profile";
import { GRAPH_URL } from "./cloud-client";

type GraphReply = {
  id?: string;
  h?: string;
  success?: boolean;
  error?: { code?: number; message?: string; error_user_msg?: string };
};

export type ProfileOptions = {
  accessToken: string;
  phoneNumberId: string;
  appId: string;
  siteUrl: string;
  fetch?: typeof fetch;
};

/** Nastavi ukaze, sliko, opis in spletni strani številke. Ponovni klic vpiše iste vrednosti. */
export async function applyProfile(o: ProfileOptions): Promise<void> {
  const doFetch = o.fetch ?? fetch;
  const bearer = { authorization: `Bearer ${o.accessToken}` };
  async function call(step: string, url: string, init: RequestInit): Promise<GraphReply> {
    const res = await doFetch(url, {
      ...init,
      method: "POST",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as GraphReply;
    if (!res.ok || json.error) {
      const e = json.error;
      throw new Error(
        `${step}: Meta ${e?.code ?? `HTTP ${res.status}`}: ${e?.error_user_msg ?? e?.message ?? "neznana napaka"}`,
      );
    }
    return json;
  }
  async function set(step: string, path: string, body: unknown) {
    const r = await call(step, `${GRAPH_URL}/${o.phoneNumberId}/${path}`, {
      headers: { ...bearer, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.success) throw new Error(`${step}: Meta spremembe ni potrdila.`);
  }

  await set("Ukazi", "conversational_automation", { commands: COMMANDS, prompts: PROMPTS });

  const picture = await doFetch(new URL(PROFILE_PICTURE, o.siteUrl), {
    signal: AbortSignal.timeout(15_000),
  });
  if (!picture.ok || !picture.headers.get("content-type")?.startsWith("image/png")) {
    throw new Error(`Slika: ni je mogoče prebrati (HTTP ${picture.status})`);
  }
  const data = await picture.arrayBuffer();
  const q = new URLSearchParams({
    file_name: "abrakadabrica.png",
    file_length: String(data.byteLength),
    file_type: "image/png",
  });
  const session = await call("Slika", `${GRAPH_URL}/${o.appId}/uploads?${q}`, { headers: bearer });
  if (!session.id) throw new Error("Slika: Meta ni začela nalaganja.");
  const upload = await call("Slika", `${GRAPH_URL}/${session.id}`, {
    headers: { authorization: `OAuth ${o.accessToken}`, file_offset: "0" },
    body: data,
  });
  if (!upload.h) throw new Error("Slika: Meta ni vrnila oznake datoteke.");

  await set("Profil", "whatsapp_business_profile", {
    messaging_product: "whatsapp",
    ...businessProfile(o.siteUrl),
    profile_picture_handle: upload.h,
  });
}
