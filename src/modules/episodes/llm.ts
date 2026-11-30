/** Vmesnik za jezikovni model (PRD: Planer, Pisec, Checker). */
export type LlmStep = "planner" | "writer" | "checker" | "rewrite";

export type LlmRequest = {
  step: LlmStep;
  tier: "strong" | "fast";
  system: string;
  prompt: string;
  maxTokens: number;
};

export type LlmResponse = {
  text: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costEur: number;
  latencyMs: number;
};

export interface LlmClient {
  readonly provider: string;
  complete(req: LlmRequest): Promise<LlmResponse>;
}
