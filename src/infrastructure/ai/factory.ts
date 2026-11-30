import type { AppEnv } from "@/config/env";
import type { LlmClient } from "@/modules/episodes/llm";
import { AnthropicLlmClient } from "./anthropic-client";
import { FakeLlmClient } from "./fake-llm";

export function createLlmClient(env: AppEnv): LlmClient {
  if (env.llm === "anthropic" && env.anthropicApiKey) {
    return new AnthropicLlmClient(env.anthropicApiKey, env.models);
  }
  return new FakeLlmClient();
}
