/** Prepis govora v slovenščino (narek, zvočni komentarji). */
export interface TranscriptionClient {
  readonly provider: string;
  transcribe(audio: Blob, filename: string): Promise<string>;
}
