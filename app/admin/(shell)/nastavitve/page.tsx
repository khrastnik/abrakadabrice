import { getAdminCtx } from "@/server/context";
import { PageHead } from "@/ui/page-head";
import { SettingsForm } from "./settings-form";

export default async function Nastavitve() {
  const ctx = await getAdminCtx();
  const settings = await ctx.repo.settings.get();
  const { env } = ctx;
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
    </>
  );
}
