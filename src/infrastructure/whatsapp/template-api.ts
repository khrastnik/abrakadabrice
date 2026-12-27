import { EVENING_TEMPLATE, eveningTemplateDefinition } from "@/modules/whatsapp/template";
import { GRAPH_URL } from "./cloud-client";

export type TemplateInfo = {
  status: string;
  category: string;
  rejectedReason: string | null;
};

type Row = {
  name: string;
  language: string;
  status: string;
  category: string;
  rejected_reason?: string;
};
type Response_<T = Row> = Partial<Row> & {
  data?: T[];
  success?: boolean;
  error?: { code?: number; message?: string; error_user_msg?: string };
};

const toInfo = (r: Partial<Row>): TemplateInfo => ({
  status: r.status ?? "PENDING",
  category: r.category ?? "UTILITY",
  rejectedReason: r.rejected_reason && r.rejected_reason !== "NONE" ? r.rejected_reason : null,
});

/** Vrstica iz `subscribed_apps`: aplikacija, ki prejema dogodke računa WhatsApp. */
type SubscribedApp = { whatsapp_business_api_data?: { id?: string } };

/**
 * Račun WhatsApp Business (WABA) pri Meti: večerna predloga (stanje, oddaja) in povezava računa
 * z aplikacijo. Brez povezave Meta sporočil ne pošlje na webhook, čeprav je ta potrjen in
 * naročen na `messages` (META-SETUP C3).
 */
export function templateApi(o: { accessToken: string; wabaId: string; fetch?: typeof fetch }) {
  const base = `${GRAPH_URL}/${o.wabaId}/message_templates`;
  const apps = `${GRAPH_URL}/${o.wabaId}/subscribed_apps`;
  async function call<T = Row>(url: string, body?: unknown): Promise<Response_<T>> {
    const res = await (o.fetch ?? fetch)(url, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${o.accessToken}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as Response_<T>;
    if (!res.ok || json.error) {
      const e = json.error;
      throw new Error(
        `Meta ${e?.code ?? `HTTP ${res.status}`}: ${e?.error_user_msg ?? e?.message ?? "neznana napaka"}`,
      );
    }
    return json;
  }
  return {
    /** Stanje oddane predloge; null = še ni oddana. */
    async status(): Promise<TemplateInfo | null> {
      const r = await call(
        `${base}?name=${EVENING_TEMPLATE}&fields=name,status,category,language,rejected_reason`,
      );
      // Metin filter `name` išče tudi delna ujemanja.
      const row = r.data?.find((t) => t.name === EVENING_TEMPLATE);
      return row ? toInfo(row) : null;
    },
    async submit(siteUrl: string): Promise<TemplateInfo> {
      return toInfo(await call(base, eveningTemplateDefinition(siteUrl)));
    },
    /** Ali Meta sporočila tega računa pošilja aplikaciji `appId`. */
    async connected(appId: string): Promise<boolean> {
      const r = await call<SubscribedApp>(apps);
      return Boolean(r.data?.some((a) => a.whatsapp_business_api_data?.id === appId));
    },
    /** Poveže račun z aplikacijo, ki ji pripada žeton. */
    async connect(): Promise<void> {
      const r = await call(apps, {});
      if (!r.success) throw new Error("Meta povezave ni potrdila.");
    },
  };
}
