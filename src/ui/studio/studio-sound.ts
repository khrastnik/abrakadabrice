"use client";

import { highPass } from "@/modules/audio/filters";
import { rebuildVoice, VOICE_RATE } from "@/modules/audio/rebuild-voice";
import { loadModels, ModelPool } from "./voice-models";
import { savedVoice, saveVoice } from "./voice-store";

const LOAD_ERROR =
  "Studijskega zvoka ni bilo mogoče pripraviti. Poskusi znova ali izklopi »Studijski zvok«.";

type Pools = { read: ModelPool; speak: ModelPool };

/**
 * Studijski zvok: glas brez šuma in odmeva prostora. Teče v tem brskalniku, posnetek ne gre
 * nikamor. Rezultate hrani po ključu, da predogled in objava ne računata dvakrat.
 */
export class StudioSound {
  private pools: Promise<Pools> | null = null;
  private results = new Map<string, Promise<Float32Array>>();
  private total = 0;
  private done = 0;
  private started = 0;
  private closed = false;

  /** `onStatus` dobi besedilo o napredku. */
  constructor(private onStatus: (text: string) => void = () => {}) {}

  /** Vzorci morajo biti mono pri 48 kHz. `keep`: rezultat preživi osvežitev strani. */
  clean(key: string, samples: Float32Array, keep = true): Promise<Float32Array> {
    const known = this.results.get(key);
    if (known) return known;
    const job = this.process(key, samples, keep).catch((e) => {
      this.results.delete(key);
      if (!this.closed) console.error("Studijski zvok:", e);
      this.stop();
      throw new Error(LOAD_ERROR);
    });
    this.results.set(key, job);
    return job;
  }

  close() {
    this.closed = true;
    this.stop();
    this.results.clear();
  }

  private async process(key: string, samples: Float32Array, keep: boolean) {
    const saved = keep ? await savedVoice(key, samples.length) : null;
    if (saved) return saved;
    this.total += samples.length;
    const { read, speak } = await (this.pools ??= this.open());
    this.started ||= performance.now();
    this.report();
    const out = await rebuildVoice(
      highPass(samples, VOICE_RATE, 80),
      { read: (x, n) => read.run(x, n), speak: (x, n) => speak.run(x, n) },
      (n) => {
        this.done += n;
        this.report();
      },
    );
    if (keep) await saveVoice(key, out);
    return out;
  }

  private async open(): Promise<Pools> {
    const [read, speak] = await loadModels((percent) =>
      this.onStatus(`Prenašam model za studijski zvok (samo prvič) … ${percent} %`),
    );
    if (this.closed) throw new Error("Studijski zvok je zaprt");
    // Vsaka nit ima svojo kopijo modela, zato jih je na šibkejšem računalniku manj.
    const cores = navigator.hardwareConcurrency || 4;
    const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
    const threads = Math.min(memory < 8 ? 2 : 6, Math.max(1, Math.floor(cores / 2) - 1));
    return {
      read: new ModelPool(read, threads >= 5 ? 2 : 1),
      speak: new ModelPool(speak, threads),
    };
  }

  private report() {
    const part = this.done / this.total;
    const elapsed = performance.now() - this.started;
    // Prvi kosi so vsi hkrati v delu, zato je ocena smiselna šele po desetini.
    const left = part >= 0.1 && part < 1 ? Math.ceil((elapsed * (1 / part - 1)) / 60_000) : 0;
    const eta = left ? `, še približno ${left} min` : "";
    this.onStatus(`Pripravljam studijski zvok … ${Math.floor(100 * part)} %${eta}`);
  }

  private stop() {
    void this.pools?.then(
      (p) => {
        p.read.close();
        p.speak.close();
      },
      () => {},
    );
    this.pools = null;
    this.total = 0;
    this.done = 0;
    this.started = 0;
  }
}
