import fs from "node:fs";
import path from "node:path";
import type { World } from "../worlds/types";
import type { LlmClient, LlmRequest, LlmResponse } from "./llm";
import {
  SECTION_DEFS,
  SECTION_KEYS,
  WPM,
  type CheckerResult,
  type Section,
  type SectionKey,
} from "./types";

export const PROMPT_VERSION = "v1";

const cache = new Map<string, string>();
export function loadPrompt(name: "planner" | "writer" | "rewrite" | "checker"): string {
  const key = `${name}.${PROMPT_VERSION}`;
  if (!cache.has(key)) {
    cache.set(key, fs.readFileSync(path.join(process.cwd(), "prompts", `${key}.md`), "utf8"));
  }
  return cache.get(key)!;
}

/** Vhod je JSON med oznakama, da ga lahko prebere tudi FakeLlmClient. */
export const wrapInput = (data: unknown) => `<<<INPUT\n${JSON.stringify(data, null, 2)}\nINPUT>>>`;

export function readInput<T>(prompt: string): T {
  const m = prompt.match(/<<<INPUT\n([\s\S]*?)\nINPUT>>>/);
  if (!m) throw new Error("Manjka vhod");
  return JSON.parse(m[1]) as T;
}

export function parseJson<T>(text: string): T {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Model ni vrnil JSON");
  return JSON.parse(text.slice(start, end + 1)) as T;
}

export type WorldContext = {
  name: string;
  setting: string;
  hero: World["hero"];
  characters: World["characters"];
  places: string[];
  ritual: string;
  rules: string;
  forbidden: string[];
  recentSummaries: string[];
};

export const worldContext = (w: World, recentSummaries: string[]): WorldContext => ({
  name: w.name,
  setting: w.setting,
  hero: w.hero,
  characters: w.characters,
  places: w.places,
  ritual: w.ritual,
  rules: w.aiRules,
  forbidden: w.forbidden,
  recentSummaries,
});

export type PlannerInput = {
  world: WorldContext;
  kind: string;
  keywords: string[];
  outline: string;
  aiNote: string | null;
  targetWords: number;
};
export type Plan = {
  title: string;
  teaser: string;
  problem?: string;
  arcStep?: string;
  sections: { key: SectionKey; intent: string }[];
  newFacts?: string[];
};
export type WriterInput = PlannerInput & { plan: Plan };
export type RewriteInput = {
  world: WorldContext;
  sections: Section[];
  targets: { key: SectionKey; instructions: string[] }[];
};
export type CheckerInput = {
  world: WorldContext;
  title: string;
  teaser: string;
  sections: Section[];
};
export type AiCheck = NonNullable<CheckerResult["ai"]>;

export type UsageSink = (step: string, r: LlmResponse) => Promise<void>;

async function call(llm: LlmClient, req: LlmRequest, sink: UsageSink) {
  const r = await llm.complete(req);
  await sink(req.step, r);
  return r;
}

const targetWords = (targetSeconds: number) => Math.round((targetSeconds / 60) * WPM);

export function normalizeSections(
  raw: { key: string; text: string }[],
  fallback?: Section[],
): Section[] {
  return SECTION_DEFS.map((d) => {
    const found = raw.find((s) => s.key === d.key);
    const prev = fallback?.find((s) => s.key === d.key);
    return { key: d.key, label: d.label, text: (found?.text ?? prev?.text ?? "").trim() };
  });
}

export async function planAndWrite(
  llm: LlmClient,
  input: Omit<PlannerInput, "targetWords"> & { targetSeconds: number },
  sink: UsageSink,
): Promise<{ plan: Plan; sections: Section[] }> {
  const base: PlannerInput = { ...input, targetWords: targetWords(input.targetSeconds) };
  const planRes = await call(
    llm,
    {
      step: "planner",
      tier: "fast",
      system: loadPrompt("planner"),
      prompt: wrapInput(base),
      maxTokens: 4000,
    },
    sink,
  );
  const plan = parseJson<Plan>(planRes.text);
  plan.title = (plan.title ?? "").slice(0, 40);
  plan.teaser = (plan.teaser ?? "").slice(0, 120);
  const writerInput: WriterInput = { ...base, plan };
  const writeRes = await call(
    llm,
    {
      step: "writer",
      tier: "strong",
      system: loadPrompt("writer").replace("{{targetWords}}", String(base.targetWords)),
      prompt: wrapInput(writerInput),
      maxTokens: 16000,
    },
    sink,
  );
  const out = parseJson<{ sections: { key: string; text: string }[] }>(writeRes.text);
  return { plan, sections: normalizeSections(out.sections) };
}

export async function rewriteSections(
  llm: LlmClient,
  input: RewriteInput,
  sink: UsageSink,
): Promise<Section[]> {
  const res = await call(
    llm,
    {
      step: "rewrite",
      tier: "strong",
      system: loadPrompt("rewrite"),
      prompt: wrapInput(input),
      maxTokens: 8000,
    },
    sink,
  );
  const out = parseJson<{ sections: { key: string; text: string }[] }>(res.text);
  const allowed = new Set(input.targets.map((t) => t.key));
  const changed = out.sections.filter((s) => allowed.has(s.key as SectionKey));
  return normalizeSections(changed, input.sections);
}

export async function aiCheck(
  llm: LlmClient,
  input: CheckerInput,
  sink: UsageSink,
): Promise<AiCheck> {
  const res = await call(
    llm,
    {
      step: "checker",
      tier: "fast",
      system: loadPrompt("checker"),
      prompt: wrapInput(input),
      maxTokens: 2000,
    },
    sink,
  );
  const out = parseJson<AiCheck>(res.text);
  return { scores: out.scores ?? {}, gates: out.gates ?? {}, notes: out.notes ?? [] };
}

export { SECTION_KEYS };
