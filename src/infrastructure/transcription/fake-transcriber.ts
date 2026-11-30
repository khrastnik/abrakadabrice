import type { TranscriptionClient } from "@/modules/episodes/transcription";

/** Deterministični prepis za razvoj in teste (ni OPENAI_API_KEY). */
export class FakeTranscriber implements TranscriptionClient {
  readonly provider = "fake";
  async transcribe(audio: Blob): Promise<string> {
    const seconds = Math.max(1, Math.round(audio.size / 16000));
    return `Lisička najde v snegu majhen srebrn zvonček in skupaj s prijatelji išče, komu je padel. (testni prepis, ${seconds} s)`;
  }
}
