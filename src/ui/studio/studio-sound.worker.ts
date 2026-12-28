import * as ort from "onnxruntime-web/webgpu";
import { highPass } from "@/modules/audio/filters";
import { RESTORE_BINS, RESTORE_RATE, restoreVoice } from "@/modules/audio/restore";

/**
 * Model za obnovo govora (36 MB, OpenRAIL, komercialna raba dovoljena). Različica je pripeta z
 * revizijo in zgoščeno vrednostjo; brskalnik ga prenese enkrat. Spremenljivki sta za e2e teste.
 */
const MODEL_URL =
  process.env.NEXT_PUBLIC_STUDIO_MODEL_URL ||
  "https://huggingface.co/audiojs/restore/resolve/225593bdd317145541154ada0c1f4c840505d845/restore.fp16.onnx";
const MODEL_SHA256 =
  process.env.NEXT_PUBLIC_STUDIO_MODEL_SHA256 ||
  "46eb6ebb05cc50bb6c3b1af87e3c4542bf30cedbcc356e2c68646d3bbf9a65f1";
const MODEL_CACHE = "abk-studio-model";

export type CleanRequest = { id: number; samples: Float32Array };
export type CleanResponse = { id: number; samples: Float32Array } | { id: number; error: string };

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  wasm: new URL("onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm", import.meta.url).href,
};

async function sha256(data: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function modelBytes(): Promise<ArrayBuffer> {
  const cache = await caches.open(MODEL_CACHE).catch(() => null);
  const saved = await cache?.match(MODEL_URL);
  if (saved) {
    const data = await saved.arrayBuffer();
    if ((await sha256(data)) === MODEL_SHA256) return data;
    await cache?.delete(MODEL_URL);
  }
  const res = await fetch(MODEL_URL, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error(`Model: HTTP ${res.status}`);
  const data = await res.arrayBuffer();
  if ((await sha256(data)) !== MODEL_SHA256) throw new Error("Model: napačna zgoščena vrednost");
  // Brez prostora v predpomnilniku se model naslednjič prenese znova.
  await cache?.put(MODEL_URL, new Response(data)).catch(() => {});
  return data;
}

async function openModel(): Promise<ort.InferenceSession> {
  const data = await modelBytes();
  const gpu = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (await gpu?.requestAdapter().catch(() => null)) {
    try {
      return await ort.InferenceSession.create(data, { executionProviders: ["webgpu"] });
    } catch (e) {
      console.warn("Studijski zvok: brez grafične kartice, računam s procesorjem.", e);
    }
  }
  return ort.InferenceSession.create(data, { executionProviders: ["wasm"] });
}

let session: Promise<ort.InferenceSession> | null = null;

async function clean(samples: Float32Array): Promise<Float32Array> {
  session ??= openModel();
  const model = await session.catch((e) => {
    session = null;
    throw e;
  });
  return restoreVoice(highPass(samples, RESTORE_RATE, 80), async (spectrum, frames) => {
    const input = new ort.Tensor("float32", spectrum, [1, 2, RESTORE_BINS, frames]);
    const result = await model.run({ [model.inputNames[0]]: input });
    const output = result[model.outputNames[0]];
    const data = (await output.getData()) as Float32Array;
    output.dispose();
    return data;
  });
}

const post = (r: CleanResponse, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(r, transfer);

let queue: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<CleanRequest>) => {
  const { id, samples } = e.data;
  // En odsek naenkrat: model hkrati ne more teči dvakrat.
  queue = queue.then(async () => {
    try {
      const out = await clean(samples);
      post({ id, samples: out }, [out.buffer]);
    } catch (err) {
      post({ id, error: err instanceof Error ? err.message : String(err) });
    }
  });
};
