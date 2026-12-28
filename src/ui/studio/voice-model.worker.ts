import * as ort from "onnxruntime-web/wasm";

/** En model v svoji niti. Računa procesor: na grafični kartici je vokoder vračal napačen zvok. */
export type ModelRequest =
  { type: "load"; model: ArrayBuffer } | { type: "run"; data: Float32Array; frames: number };
export type ModelResponse = { output: Float32Array | null } | { error: string };

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  wasm: new URL("onnxruntime-web/ort-wasm-simd-threaded.wasm", import.meta.url).href,
};

let session: ort.InferenceSession | null = null;

async function handle(r: ModelRequest): Promise<Float32Array | null> {
  if (r.type === "load") {
    session = await ort.InferenceSession.create(r.model, { executionProviders: ["wasm"] });
    return null;
  }
  if (!session) throw new Error("Model ni naložen");
  const input = new ort.Tensor("float32", r.data, [1, r.frames, r.data.length / r.frames]);
  const result = await session.run({ [session.inputNames[0]]: input });
  return Float32Array.from(result[session.outputNames[0]].data as Float32Array);
}

const post = (r: ModelResponse, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(r, transfer);

self.onmessage = async (e: MessageEvent<ModelRequest>) => {
  try {
    const output = await handle(e.data);
    post({ output }, output ? [output.buffer as ArrayBuffer] : []);
  } catch (err) {
    post({ error: err instanceof Error ? err.message : String(err) });
  }
};
