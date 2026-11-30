import type { AppEnv } from "@/config/env";
import type { TranscriptionClient } from "@/modules/episodes/transcription";
import { FakeTranscriber } from "./fake-transcriber";
import { OpenAiTranscriber } from "./openai-transcriber";

export function createTranscriptionClient(env: AppEnv): TranscriptionClient {
  if (env.transcription === "openai" && env.openaiApiKey) {
    return new OpenAiTranscriber(env.openaiApiKey, env.transcribeModel);
  }
  return new FakeTranscriber();
}
