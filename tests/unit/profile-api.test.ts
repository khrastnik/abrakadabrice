import { describe, expect, it, vi } from "vitest";
import { applyProfile } from "@/infrastructure/whatsapp/profile-api";
import {
  businessProfile,
  COMMANDS,
  PROFILE_LIMITS as L,
  PROMPTS,
} from "@/modules/whatsapp/profile";

const png = () => new Response(new Uint8Array(5), { headers: { "content-type": "image/png" } });
function graph(over: Record<string, () => Response> = {}) {
  const f = vi.fn(async (...[input]: [string | URL, RequestInit?]) => {
    const url = String(input);
    for (const [part, r] of Object.entries(over)) if (url.includes(part)) return r();
    if (url.endsWith(".png")) return png();
    if (url.includes("/uploads?")) return Response.json({ id: "upload:abc" });
    if (url.endsWith("/upload:abc")) return Response.json({ h: "2:handle" });
    return Response.json({ success: true });
  });
  const run = () =>
    applyProfile({
      accessToken: "tok",
      phoneNumberId: "5",
      appId: "7",
      siteUrl: "https://a.si",
      fetch: f as unknown as typeof fetch,
    });
  return { f, run };
}

describe("poslovni profil in ukazi", () => {
  it("besedila so znotraj Metinih omejitev, brez emojijev v ukazih in brez omembe AI", () => {
    const p = businessProfile("https://a.si/");
    expect(p.about.length).toBeLessThanOrEqual(L.about);
    expect(p.description.length).toBeLessThanOrEqual(L.description);
    expect(p.websites).toEqual(["https://a.si/landing", "https://a.si/zasebnost"]);
    for (const c of COMMANDS) {
      expect(c.command_name).toMatch(/^[a-z]{1,32}$/);
      expect(c.command_description.length).toBeLessThanOrEqual(L.commandHint);
    }
    for (const t of PROMPTS) expect(t.length).toBeLessThanOrEqual(L.prompt);
    const all = JSON.stringify([p, COMMANDS, PROMPTS]);
    expect(all).not.toMatch(/\bAI\b|\p{Extended_Pictographic}/u);
  });

  it("vpiše ukaze, naloži sliko in jo poveže s profilom", async () => {
    const { f, run } = graph();
    await run();
    const calls = f.mock.calls.map(([u, i]) => ({ url: String(u), init: i! }));
    expect(calls.map((c) => c.url)).toEqual([
      "https://graph.facebook.com/v26.0/5/conversational_automation",
      "https://a.si/whatsapp-profile.png",
      "https://graph.facebook.com/v26.0/7/uploads?file_name=abrakadabrica.png&file_length=5&file_type=image%2Fpng",
      "https://graph.facebook.com/v26.0/upload:abc",
      "https://graph.facebook.com/v26.0/5/whatsapp_business_profile",
    ]);
    expect(calls[3].init.headers).toMatchObject({ authorization: "OAuth tok", file_offset: "0" });
    expect(JSON.parse(calls[4].init.body as string)).toMatchObject({
      messaging_product: "whatsapp",
      profile_picture_handle: "2:handle",
    });
  });

  it("napaka pove, kateri korak ni uspel", async () => {
    const denied = () => Response.json({ error: { code: 10, message: "denied" } }, { status: 403 });
    await expect(graph({ uploads: denied }).run()).rejects.toThrow("Slika: Meta 10: denied");
    const html = () => new Response("prijava", { headers: { "content-type": "text/html" } });
    await expect(graph({ ".png": html }).run()).rejects.toThrow("Slika: ni je mogoče prebrati");
  });
});
