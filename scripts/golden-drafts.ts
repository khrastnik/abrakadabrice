// „Golden“ skripta (PLAN faza 3): s pravim ANTHROPIC_API_KEY ustvari 5 osnutkov za 3 svetove
// in izpiše dolžino, preglede in strošek. Največ 15 klicev modela (CLAUDE.md: ≤ 20 na zagon).
// Uporaba: ANTHROPIC_API_KEY=... pnpm exec tsx scripts/golden-drafts.ts
import { parseEnv } from "../src/config/env";
import { createLlmClient } from "../src/infrastructure/ai/factory";
import { createMemoryRepo, createMemoryState } from "../src/infrastructure/memory/memory-repo";
import {
  createDraft,
  getEpisodeBundle,
  MAX_AI_COST_PER_DRAFT_EUR,
} from "../src/modules/episodes/service";
import { countWords } from "../src/modules/episodes/checks";

const IDEAS: { slug: string; keywords: string[]; outline: string }[] = [
  {
    slug: "sepetajoci-gozd",
    keywords: ["zvonček", "prvi sneg"],
    outline: "Zvezdana najde v snegu srebrn zvonček in s prijatelji išče, komu je padel.",
  },
  {
    slug: "sepetajoci-gozd",
    keywords: ["most", "potok"],
    outline: "Ježek Bor se boji vode, prijatelji mu pomagajo zgraditi most iz vej.",
  },
  {
    slug: "zmajev-dol",
    keywords: ["veter", "prvi let"],
    outline: "Iskra prvič poleti čisto malo nad travnikom, polž Tine ga bodri.",
  },
  {
    slug: "zmajev-dol",
    keywords: ["mavrica", "izgubljena barva"],
    outline: "Mavrici nad slapom manjka modra barva, Iskra in Modrica jo poiščeta.",
  },
  {
    slug: "zvezdni-vlakec",
    keywords: ["marmelada", "zaspana mačka"],
    outline: "Vlakec ustavi na planetu iz marmelade, Kometa zaspi in vsi jo nežno zbudijo.",
  },
];

async function main() {
  const env = parseEnv(process.env as Record<string, string | undefined>);
  if (env.llm !== "anthropic") {
    console.error("Manjka ANTHROPIC_API_KEY – golden skripta potrebuje pravi model.");
    process.exit(1);
  }
  const repo = createMemoryRepo(createMemoryState());
  const llm = createLlmClient(env);
  const worlds = await repo.worlds.list();
  let total = 0;
  for (const idea of IDEAS) {
    const world = worlds.find((w) => w.slug === idea.slug)!;
    const ep = await createDraft(
      { repo, llm, actor: "golden" },
      {
        worldId: world.id,
        kind: "regular",
        keywords: idea.keywords,
        outline: idea.outline,
        dictationTranscript: null,
        aiNote: null,
        targetSeconds: 300,
      },
    );
    const b = (await getEpisodeBundle(repo, ep.id))!;
    const words = b.current!.sections.reduce((n, s) => n + countWords(s.text), 0);
    total += b.aiCostEur;
    console.log(
      `${world.name} · »${b.episode.title}« · ${words} besed · pregledi ${b.current!.checkerResult?.deterministic.passed ? "OK" : "PADLI"} · ${b.aiCostEur.toFixed(4)} €${b.aiCostEur > MAX_AI_COST_PER_DRAFT_EUR ? " ⚠ nad pragom (STOP)" : ""}`,
    );
  }
  console.log(
    `Skupaj ${total.toFixed(4)} €, povprečno ${(total / IDEAS.length).toFixed(4)} € na osnutek.`,
  );
}

void main();
