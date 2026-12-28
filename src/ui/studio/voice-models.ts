import type { ModelRequest, ModelResponse } from "./voice-model.worker";

/**
 * Sidon (Univerza v Tokiu, MIT) v obliki ONNX, 300 MB. Različica je pripeta z revizijo in
 * zgoščeno vrednostjo; brskalnik jo prenese enkrat. Spremenljivki sta za e2e teste.
 */
const BASE =
  process.env.NEXT_PUBLIC_STUDIO_MODEL_URL ||
  "https://huggingface.co/soniqo/Sidon-ONNX/resolve/a6dce244cbcd0361ef79c030e246e6f9671770c1/int8";
const [READ_SHA, SPEAK_SHA] = (
  process.env.NEXT_PUBLIC_STUDIO_MODEL_SHA256 ||
  "ff50dc41f309903ac5dc071afb969a3f950b15e77f7e226222fd0011e76910c7,b2598f7fae8913ee42a4ddedc4bb50ccd76f15546ec1f93520c19187f4a33644"
).split(",");
export const READ_MODEL = { url: `${BASE}/sidon-predictor.onnx`, sha256: READ_SHA, mb: 195 };
export const SPEAK_MODEL = { url: `${BASE}/sidon-vocoder.onnx`, sha256: SPEAK_SHA, mb: 105 };
type Model = typeof READ_MODEL;

const MODEL_CACHE = "abk-studio-model";

async function sha256(data: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Oba modela iz predpomnilnika ali z interneta; `onPercent` samo med prenosom. */
export async function loadModels(onPercent: (percent: number) => void): Promise<ArrayBuffer[]> {
  const models = [READ_MODEL, SPEAK_MODEL];
  const cache = await caches.open(MODEL_CACHE).catch(() => null);
  // Modeli prejšnjih različic samo zasedajo prostor.
  for (const old of (await cache?.keys()) ?? []) {
    if (!models.some((m) => m.url === old.url)) await cache?.delete(old);
  }
  const total = models.reduce((sum, m) => sum + m.mb, 0) * 1e6;
  let received = 0;
  const load = async (m: Model) => {
    const saved = await cache?.match(m.url);
    if (saved) {
      const data = await saved.arrayBuffer();
      if ((await sha256(data)) === m.sha256) {
        received += data.byteLength;
        return data;
      }
      await cache?.delete(m.url);
    }
    const res = await fetch(m.url, { credentials: "omit", referrerPolicy: "no-referrer" });
    if (!res.ok || !res.body) throw new Error(`Model: HTTP ${res.status}`);
    const counted = res.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(part, controller) {
          received += part.byteLength;
          onPercent(Math.min(99, Math.floor((100 * received) / total)));
          controller.enqueue(part);
        },
      }),
    );
    const data = await new Response(counted).arrayBuffer();
    if ((await sha256(data)) !== m.sha256) throw new Error("Model: napačna zgoščena vrednost");
    // Brez prostora v predpomnilniku se model naslednjič prenese znova.
    await cache?.put(m.url, new Response(data)).catch(() => {});
    return data;
  };
  return [await load(READ_MODEL), await load(SPEAK_MODEL)];
}

type Job = {
  request: ModelRequest;
  resolve: (output: Float32Array) => void;
  reject: (e: Error) => void;
};

/** Več niti z istim modelom; opravila delijo v vrstnem redu. Napaka ene niti ustavi vse. */
export class ModelPool {
  private workers: Worker[] = [];
  private idle: Worker[] = [];
  private queue: Job[] = [];
  private busy = new Map<Worker, Job>();
  private failed: Error | null = null;

  constructor(model: ArrayBuffer, size: number) {
    for (let i = 0; i < size; i++) {
      const worker = new Worker(new URL("./voice-model.worker.ts", import.meta.url));
      worker.onmessage = (e: MessageEvent<ModelResponse>) => {
        if ("error" in e.data) return this.fail(new Error(e.data.error));
        const job = this.busy.get(worker);
        this.busy.delete(worker);
        if (e.data.output) job?.resolve(e.data.output);
        this.idle.push(worker);
        this.next();
      };
      worker.onerror = (e) => this.fail(new Error(e.message || "Nit modela se je ustavila"));
      worker.postMessage({ type: "load", model } satisfies ModelRequest);
      this.workers.push(worker);
    }
  }

  run(data: Float32Array, frames: number): Promise<Float32Array> {
    if (this.failed) return Promise.reject(this.failed);
    return new Promise((resolve, reject) => {
      this.queue.push({ request: { type: "run", data, frames }, resolve, reject });
      this.next();
    });
  }

  close() {
    this.fail(new Error("Studijski zvok je zaprt"));
  }

  private next() {
    while (this.idle.length && this.queue.length) {
      const worker = this.idle.shift()!;
      const job = this.queue.shift()!;
      this.busy.set(worker, job);
      worker.postMessage(job.request);
    }
  }

  private fail(error: Error) {
    this.failed ??= error;
    this.workers.forEach((w) => w.terminate());
    this.workers = [];
    this.idle = [];
    for (const job of [...this.busy.values(), ...this.queue]) job.reject(error);
    this.busy.clear();
    this.queue = [];
  }
}
