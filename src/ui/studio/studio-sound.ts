"use client";

import type { CleanRequest, CleanResponse } from "./studio-sound.worker";

const LOAD_ERROR =
  "Studijskega zvoka ni bilo mogoče pripraviti. Poskusi znova ali izklopi »Studijski zvok«.";

/**
 * Studijski zvok: odstrani odmev prostora in šum. Teče v tem brskalniku (posnetek ne gre nikamor),
 * v do treh delavcih hkrati. Rezultate hrani po ključu, da predogled in objava ne računata dvakrat.
 */
export class StudioSound {
  private workers: Worker[] = [];
  private idle: Worker[] = [];
  private waiting: ((w: Worker) => void)[] = [];
  private cache = new Map<string, Promise<Float32Array>>();
  private nextId = 1;
  private model: Promise<string> | null = null;

  /** Vzorci morajo biti mono pri 48 kHz. */
  clean(key: string, samples: Float32Array): Promise<Float32Array> {
    const known = this.cache.get(key);
    if (known) return known;
    const job = this.run(samples);
    this.cache.set(key, job);
    job.catch(() => this.cache.delete(key));
    return job;
  }

  close() {
    this.workers.forEach((w) => w.terminate());
    this.workers = [];
    this.idle = [];
    this.waiting = [];
    this.cache.clear();
    void this.model?.then(URL.revokeObjectURL, () => {});
    this.model = null;
  }

  /**
   * Model (34 MB, stisnjen 13 MB) prenesemo enkrat in ga damo delavcem kot blob. Če ga vsak prenaša
   * sam, Chrome vzporedne prenose iste velike datoteke občasno prekine.
   */
  private loadModel(): Promise<string> {
    this.model ??= (async () => {
      const res = await fetch(new URL("@lofcz/deepfilternet-web/df_bg.wasm", import.meta.url));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = await res.arrayBuffer();
      return URL.createObjectURL(new Blob([bytes], { type: "application/wasm" }));
    })().catch((e) => {
      this.model = null;
      console.error("Studijski zvok:", e);
      throw new Error(LOAD_ERROR);
    });
    return this.model;
  }

  private acquire(): Promise<Worker> {
    const free = this.idle.pop();
    if (free) return Promise.resolve(free);
    const limit = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    if (this.workers.length < limit) {
      const w = new Worker(new URL("./studio-sound.worker.ts", import.meta.url));
      this.workers.push(w);
      return Promise.resolve(w);
    }
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  private release(w: Worker) {
    if (!this.workers.includes(w)) return;
    const next = this.waiting.shift();
    if (next) next(w);
    else this.idle.push(w);
  }

  private async run(samples: Float32Array): Promise<Float32Array> {
    const modelUrl = await this.loadModel();
    const w = await this.acquire();
    const id = this.nextId++;
    try {
      return await new Promise<Float32Array>((resolve, reject) => {
        w.onmessage = (e: MessageEvent<CleanResponse>) => {
          if (e.data.id !== id) return;
          if ("error" in e.data) {
            console.error("Studijski zvok:", e.data.error);
            reject(new Error(LOAD_ERROR));
          } else resolve(e.data.samples);
        };
        w.onerror = (e) => {
          console.error("Studijski zvok:", e.message);
          reject(new Error(LOAD_ERROR));
        };
        w.postMessage({ id, samples, modelUrl } satisfies CleanRequest);
      });
    } finally {
      this.release(w);
    }
  }
}
