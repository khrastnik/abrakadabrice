import { describe, expect, it, vi } from "vitest";
import { templateApi } from "@/infrastructure/whatsapp/template-api";

const api = (body: unknown, status = 200) => {
  const f = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
    Response.json(body, { status }),
  );
  return {
    f,
    t: templateApi({ accessToken: "tok", wabaId: "9", fetch: f as unknown as typeof fetch }),
  };
};
const row = { name: "abrakadabrica_pravljica_v1", language: "sl", category: "UTILITY" };

describe("večerna predloga pri Meti", () => {
  it("stanje: natančno ime, brez predloge null, razlog zavrnitve", async () => {
    const other = { ...row, name: "abrakadabrica_pravljica_v10", status: "APPROVED" };
    expect(await api({ data: [other] }).t.status()).toBeNull();
    const rejected = { ...row, status: "REJECTED", rejected_reason: "INVALID_FORMAT" };
    expect(await api({ data: [other, rejected] }).t.status()).toEqual({
      status: "REJECTED",
      category: "UTILITY",
      rejectedReason: "INVALID_FORMAT",
    });
    const ok = { ...row, status: "APPROVED", rejected_reason: "NONE" };
    expect((await api({ data: [ok] }).t.status())!.rejectedReason).toBeNull();
  });
  it("oddaja pošlje definicijo na pravi račun in vrne kategorijo, ki jo določi Meta", async () => {
    const { f, t } = api({ id: "1", status: "PENDING", category: "MARKETING" });
    expect(await t.submit("https://a.si")).toMatchObject({
      status: "PENDING",
      category: "MARKETING",
    });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v26.0/9/message_templates");
    expect(JSON.parse(init.body as string)).toMatchObject({ name: row.name, language: "sl" });
  });
  it("povezava računa: samo naša aplikacija šteje, brez vrstic ni povezan", async () => {
    const app = (id: string) => ({ whatsapp_business_api_data: { id, name: "x" } });
    expect(await api({ data: [] }).t.connected("7")).toBe(false);
    expect(await api({ data: [app("70")] }).t.connected("7")).toBe(false);
    expect(await api({ data: [app("70"), app("7")] }).t.connected("7")).toBe(true);
  });
  it("poveže račun z aplikacijo in zavrne nepotrjen odgovor", async () => {
    const { f, t } = api({ success: true });
    await t.connect();
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v26.0/9/subscribed_apps");
    expect(init.method).toBe("POST");
    await expect(api({}).t.connect()).rejects.toThrow("ni potrdila");
  });
  it("potekel žeton vrne razumljivo napako", async () => {
    const { t } = api({ error: { code: 190, message: "Session has expired" } }, 401);
    await expect(t.status()).rejects.toThrow("Meta 190: Session has expired");
  });
});
