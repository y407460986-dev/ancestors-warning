// Stand-in for onnxruntime-web on the main thread (aliased in vite.config.ts).
// In worker mode the SDK runs ONNX Runtime inside its own prebuilt worker bundle (ONNX Runtime Web 1.24.3), which
// loads its .mjs/.wasm files from /ort/. The main thread never calls it; without this stand-in the bundler would also
// emit a second 25 MB copy of the WebAssembly runtime. If anything ever does call it, it fails loudly.
function unavailable(): never {
  throw new Error('ONNX Runtime Web is only available inside the OCR worker (worker: true).');
}

export const env = Object.freeze({
  get wasm(): never {
    return unavailable();
  },
  get webgpu(): never {
    return unavailable();
  },
});

export const InferenceSession = Object.freeze({ create: unavailable });

export function Tensor(): never {
  return unavailable();
}

export default { env, InferenceSession, Tensor };
