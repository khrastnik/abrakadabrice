import { getAdminCtx } from "@/server/context";
import { PageHead } from "@/ui/page-head";
import { templateApi, type TemplateInfo } from "@/infrastructure/whatsapp/template-api";
import { SettingsForm } from "./settings-form";
import { WhatsAppCard } from "./whatsapp-card";

export default async function Nastavitve() {
  const ctx = await getAdminCtx();
  const settings = await ctx.repo.settings.get();
  const { env } = ctx;
  let template: TemplateInfo | null = null;
  let connected: boolean | null = null;
  let templateError: string | null = null;
  if (env.whatsappTemplates) {
    try {
      const api = templateApi(env.whatsappTemplates);
      [template, connected] = await Promise.all([
        api.status(),
        env.whatsappAppId ? api.connected(env.whatsappAppId) : null,
      ]);
    } catch (e) {
      templateError = (e as Error).message;
    }
  }
  return (
    <>
      <PageHead title="Nastavitve" sub="Pripovedovalci, ura dostave in beta zastavice" />
      <SettingsForm settings={settings} />
      <div className="card card-pad" style={{ maxWidth: 560, marginTop: 16 }}>
        <div className="lbl">Zunanje storitve</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>
          <li>
            AI osnutki:{" "}
            {env.llm === "anthropic"
              ? `Anthropic (${env.models.writer} / ${env.models.fast})`
              : "testni (ni ANTHROPIC_API_KEY)"}
          </li>
          <li>
            Prepis govora:{" "}
            {env.transcription === "openai"
              ? `OpenAI ${env.transcribeModel}`
              : "testni (ni OPENAI_API_KEY)"}
          </li>
          <li>Baza: {env.backend === "supabase" ? "Supabase" : "v pomnilniku (razvoj)"}</li>
        </ul>
      </div>
      <WhatsAppCard
        configured={Boolean(env.whatsappTemplates)}
        sending={Boolean(env.whatsapp)}
        publicNumber={env.whatsappNumber}
        connected={connected}
        template={template}
        error={templateError}
      />
    </>
  );
}
