// AudioWorklet: pošilja mono vzorce v glavno nit v blokih po 2048 (z vrhom in RMS za merilnik).
class RecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(2048);
    this.len = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input[0]) {
      const ch = input[0];
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.len++] = ch[i];
        if (this.len === this.buf.length) {
          let peak = 0;
          let sum = 0;
          for (let j = 0; j < this.len; j++) {
            const v = this.buf[j];
            const a = v < 0 ? -v : v;
            if (a > peak) peak = a;
            sum += v * v;
          }
          const samples = this.buf.slice(0, this.len);
          this.port.postMessage({ samples, peak, rms: Math.sqrt(sum / this.len) }, [samples.buffer]);
          this.len = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("abk-recorder", RecorderProcessor);
