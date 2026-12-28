"use client";

import type { CleanRequest, CleanResponse } from "./studio-sound.worker";

const LOAD_ERROR =
  "Studijskega zvoka ni bilo mogoče pripraviti. Poskusi znova ali izklopi »Studijski zvok«.";

type Waiting = { resolve: (samples: Float32Array) => void; reject: (e: Error) => void };

/**
 * Studijski zvok: odstrani odmev prostora in šum. Teče v tem brskalniku, posnetek ne gre nikamor.
 * Rezultate hrani po ključu, da predogled in objava ne računata dvakrat.
 */
export class StudioSound {
  private worker: Worker | null = null;
  private waiting = new Map<number, Waiting>();
  private cache = new Map<string, Promise<Float32Array>>();
  private nextId = 1;

  /** Vzorci morajo biti mono pri 48 kHz. */
  clean(key: string, samples: Float32Array): Promise<Float32Array> {
    const known = this.cache.get(key);
    if (known) return known;
    const job = new Promise<Float32Array>((resolve, reject) => {
      const worker = (this.worker ??= this.open());
      const id = this.nextId++;
      this.waiting.set(id, { resolve, reject });
      worker.postMessage({ id, samples } satisfies CleanRequest);
    });
    this.cache.set(key, job);
    job.catch(() => this.cache.delete(key));
    return job;
  }

  close() {
    this.worker?.terminate();
    this.worker = null;
    this.waiting.clear();
    this.cache.clear();
  }

  private open(): Worker {
    const worker = new Worker(new URL("./studio-sound.worker.ts", import.meta.url));
    worker.onmessage = (e: MessageEvent<CleanResponse>) => {
      const w = this.waiting.get(e.data.id);
      this.waiting.delete(e.data.id);
      if ("error" in e.data) {
        console.error("Studijski zvok:", e.data.error);
        w?.reject(new Error(LOAD_ERROR));
      } else w?.resolve(e.data.samples);
    };
    worker.onerror = (e) => {
      console.error("Studijski zvok:", e.message);
      worker.terminate();
      if (this.worker === worker) this.worker = null;
      for (const w of this.waiting.values()) w.reject(new Error(LOAD_ERROR));
      this.waiting.clear();
    };
    return worker;
  }
}
