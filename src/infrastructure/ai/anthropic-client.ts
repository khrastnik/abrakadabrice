import Anthropic from "@anthropic-ai/sdk";
import type { LlmClient, LlmRequest, LlmResponse } from "@/modules/episodes/llm";

/** USD na 1M žetonov (claude-api, 2026-11). Pretvorba v EUR je približna (DECISIONS #16). */
const PRICES: Record<string, { in: number; out: number }> = {
  "claude-opus-5-5": { in: 4, out: 20 },
  "claude-sonnet-5-5": { in: 2, out: 10 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
};
const USD_TO_EUR = 0.92;

export function costEur(model: string, inputTokens: number, outputTokens: number): number {
  const p = PRICES[model] ?? PRICES["claude-opus-5-5"];
  return ((inputTokens * p.in + outputTokens * p.out) / 1_000_000) * USD_TO_EUR;
}

export class AnthropicLlmClient implements LlmClient {
  readonly provider = "anthropic";
  private client: Anthropic;

  constructor(
    apiKey: string,
    private models: { writer: string; fast: string; writerEffort: "low" | "medium" | "high" },
  ) {
    this.client = new Anthropic({ apiKey });
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    const model = req.tier === "strong" ? this.models.writer : this.models.fast;
    const started = Date.now();
    const response = await this.client.beta.messages.create({
      model,
      max_tokens: req.maxTokens,
      system: req.system,
      messages: [{ role: "user", content: req.prompt }],
      // Merjeno 30. 11.: effort "high" = ~7k izhodnih žetonov (večina razmišljanje), 0,14 € na osnutek.
      output_config: { effort: req.tier === "strong" ? this.models.writerEffort : "low" },
      ...(model.startsWith("claude-opus") || model.startsWith("claude-fable")
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    });
    if (response.stop_reason === "refusal") {
      throw new Error("Model je zavrnil zahtevo. Poskusi z drugačno zamislijo.");
    }
    const text = response.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    return {
      text,
      provider: this.provider,
      model: response.model,
      inputTokens,
      outputTokens,
      costEur: costEur(response.model, inputTokens, outputTokens),
      latencyMs: Date.now() - started,
    };
  }
}
