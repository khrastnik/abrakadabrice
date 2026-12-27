import { DeepFilter } from "@lofcz/deepfilternet-web";
import { dereverb } from "@/modules/audio/dereverb";
import { highPass } from "@/modules/audio/filters";

/** Največ toliko dB utišamo ozadje. Popolna tišina med stavki bi zvenela umetno. */
const NOISE_REDUCTION_DB = 24;
/** Zamik modela DeepFilterNet3 v vzorcih pri 48 kHz (okno in pogled naprej). */
const MODEL_DELAY = 1440;

export type CleanRequest = { id: number; samples: Float32Array; modelUrl: string };
export type CleanResponse = { id: number; samples: Float32Array } | { id: number; error: string };

async function clean(samples: Float32Array, modelUrl: string): Promise<Float32Array> {
  const x = dereverb(highPass(samples, 48000, 80), 48000);
  const model = await DeepFilter.create({
    attenuationLimit: NOISE_REDUCTION_DB,
    wasmUrl: modelUrl,
  });
  try {
    const size = model.frameLength;
    const out = new Float32Array(x.length);
    for (let at = 0; at < x.length + MODEL_DELAY; at += size) {
      const frame = new Float32Array(size);
      if (at < x.length) frame.set(x.subarray(at, Math.min(x.length, at + size)));
      const y = model.process(frame);
      for (let i = 0; i < size; i++) {
        const o = at + i - MODEL_DELAY;
        if (o >= 0 && o < out.length) out[o] = y[i];
      }
    }
    return out;
  } finally {
    model.destroy();
  }
}

const post = (r: CleanResponse, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(r, transfer);

self.onmessage = async (e: MessageEvent<CleanRequest>) => {
  const { id, samples, modelUrl } = e.data;
  try {
    const out = await clean(samples, modelUrl);
    post({ id, samples: out }, [out.buffer]);
  } catch (err) {
    post({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
