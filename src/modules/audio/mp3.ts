import { Mp3Encoder } from "@breezystack/lamejs";

/** Kodira mono Float32 v MP3 (DECISIONS #11: lamejs, čisti JS). */
export function encodeMp3(samples: Float32Array, sampleRate: number, kbps: number): Uint8Array {
  const encoder = new Mp3Encoder(1, sampleRate, kbps);
  const block = 1152;
  const chunks: Uint8Array[] = [];
  const pcm = new Int16Array(block);
  for (let i = 0; i < samples.length; i += block) {
    const n = Math.min(block, samples.length - i);
    const view = n === block ? pcm : new Int16Array(n);
    for (let j = 0; j < n; j++) {
      const s = Math.max(-1, Math.min(1, samples[i + j]));
      view[j] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    const out = encoder.encodeBuffer(view);
    if (out.length) chunks.push(new Uint8Array(out));
  }
  const end = encoder.flush();
  if (end.length) chunks.push(new Uint8Array(end));
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const result = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    result.set(c, o);
    o += c.length;
  }
  return result;
}
