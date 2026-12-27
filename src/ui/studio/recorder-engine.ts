"use client";

export type Level = { peak: number; rms: number };

/** Zajem zvoka: getUserMedia + AudioWorklet, mono Float32 pri frekvenci AudioContexta. */
export class RecorderEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private chunks: Float32Array[] = [];
  private capturing = false;
  private fadeNext = false;
  private playing: AudioBufferSourceNode | null = null;
  private taps: ((s: Float32Array) => void)[] = [];
  onLevel: (l: Level) => void = () => {};

  get sampleRate() {
    return this.ctx?.sampleRate ?? 48000;
  }

  /** Windows/strojna oprema lahko sled „utiša“ (muted): brskalnik dobi samo ničle. */
  get trackMuted(): boolean {
    return this.stream?.getAudioTracks()[0]?.muted ?? false;
  }

  onMuteChange: (muted: boolean) => void = () => {};

  get ready() {
    return this.ctx !== null;
  }

  async init(deviceId?: string) {
    await this.close();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    const track = this.stream.getAudioTracks()[0];
    if (track) {
      track.onmute = () => this.onMuteChange(true);
      track.onunmute = () => this.onMuteChange(false);
    }
    this.ctx = new AudioContext({ latencyHint: "interactive" });
    await this.ctx.audioWorklet.addModule("/worklets/recorder.js");
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, "abk-recorder", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 1,
      channelCountMode: "explicit",
    });
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    src.connect(this.node).connect(mute).connect(this.ctx.destination);
    this.node.port.onmessage = (
      e: MessageEvent<{ samples: Float32Array; peak: number; rms: number }>,
    ) => {
      this.onLevel({ peak: e.data.peak, rms: e.data.rms });
      if (this.capturing) {
        if (this.fadeNext) {
          fade(e.data.samples, this.sampleRate, "in");
          this.fadeNext = false;
        }
        this.chunks.push(e.data.samples);
      }
      for (const t of this.taps) t(e.data.samples);
    };
    if (this.ctx.state === "suspended") await this.ctx.resume();
  }

  /** Dolžina zajetega, še ne zaključenega posnetka. */
  get capturedSeconds() {
    return this.chunks.reduce((n, c) => n + c.length, 0) / this.sampleRate;
  }

  start() {
    this.chunks = [];
    this.fadeNext = false;
    this.capturing = true;
  }
  pause() {
    this.capturing = false;
  }
  resume() {
    this.keep(Infinity);
    this.fadeNext = true;
    this.capturing = true;
  }

  /** Doslej posneto (brez zaključka), za iskanje premorov in poslušanje. */
  captured(): Float32Array {
    const all = concat(this.chunks);
    this.chunks = [all];
    return all;
  }

  /** Obdrži samo prvih N sekund; konec se izteče, da spoj z nadaljevanjem ne poči. */
  keep(seconds: number) {
    const kept = this.captured().slice(0, Math.round(seconds * this.sampleRate));
    fade(kept, this.sampleRate, "out");
    this.chunks = kept.length ? [kept] : [];
  }
  stop(): Float32Array {
    this.capturing = false;
    return concat(this.chunks.splice(0));
  }
  discard() {
    this.capturing = false;
    this.chunks = [];
  }

  /** Posname N sekund neodvisno od snemanja odseka (šum ozadja, preizkus mikrofona). */
  measure(seconds: number): Promise<Float32Array> {
    const need = Math.round(seconds * this.sampleRate);
    const parts: Float32Array[] = [];
    let got = 0;
    return new Promise((resolve) => {
      const tap = (s: Float32Array) => {
        parts.push(s.slice());
        got += s.length;
        if (got >= need) {
          this.taps = this.taps.filter((t) => t !== tap);
          resolve(concat(parts).subarray(0, need));
        }
      };
      this.taps.push(tap);
    });
  }

  async play(samples: Float32Array, sampleRate = this.sampleRate) {
    this.stopPlayback();
    if (!this.ctx || !samples.length) return;
    const buf = this.ctx.createBuffer(1, samples.length, sampleRate);
    buf.copyToChannel(new Float32Array(samples), 0);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.ctx.destination);
    await new Promise<void>((resolve) => {
      src.onended = () => {
        if (this.playing === src) this.playing = null;
        resolve();
      };
      this.playing = src;
      src.start();
    });
  }

  stopPlayback() {
    this.playing?.stop();
    this.playing = null;
  }

  async close() {
    this.capturing = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.ctx && this.ctx.state !== "closed") await this.ctx.close();
    this.ctx = null;
    this.node = null;
    this.stream = null;
  }
}

/** 8-ms prehod na robu spoja. */
function fade(x: Float32Array, sampleRate: number, dir: "in" | "out") {
  const n = Math.min(x.length, Math.round(0.008 * sampleRate));
  for (let i = 0; i < n; i++) {
    if (dir === "in") x[i] *= i / n;
    else x[x.length - 1 - i] *= i / n;
  }
}

export function concat(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export async function listMicrophones(): Promise<MediaDeviceInfo[]> {
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === "audioinput");
}

/** Dekodira MP3/webm v mono Float32 pri dani frekvenci (brskalnik). */
export async function decodeToMono(data: ArrayBuffer, sampleRate = 48000): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, sampleRate, sampleRate);
  const buf = await ctx.decodeAudioData(data);
  if (buf.numberOfChannels === 1) return buf.getChannelData(0).slice();
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < ch.length; i++) out[i] += ch[i] / buf.numberOfChannels;
  }
  return out;
}
