import OpenAI from "openai";
import type { TranscriptionClient } from "@/modules/episodes/transcription";

export class OpenAiTranscriber implements TranscriptionClient {
  readonly provider = "openai";
  private client: OpenAI;

  constructor(
    apiKey: string,
    private model: string,
  ) {
    this.client = new OpenAI({ apiKey });
  }

  async transcribe(audio: Blob, filename: string): Promise<string> {
    const file = new File([audio], filename, { type: audio.type || "audio/webm" });
    const res = await this.client.audio.transcriptions.create({
      file,
      model: this.model,
      language: "sl",
    });
    return res.text.trim();
  }
}
