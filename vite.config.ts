import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import vercel from './vercel.json' with { type: 'json' };

// Production headers come from vercel.json, so `npm run preview` sends exactly what Vercel sends:
// COOP/COEP (cross-origin isolation for threaded WASM / WebGPU OCR) and the Content-Security-Policy.
const productionHeaders: Record<string, string> = Object.fromEntries(
  (vercel.headers.find((rule) => rule.source === '/(.*)')?.headers ?? []).map(({ key, value }) => [key, value]),
);

// `npm run dev` keeps only cross-origin isolation: Vite's dev client needs inline scripts and a WebSocket,
// which the production CSP (rightly) forbids.
const devHeaders: Record<string, string> = {
  'Cross-Origin-Opener-Policy': productionHeaders['Cross-Origin-Opener-Policy'] ?? 'same-origin',
  'Cross-Origin-Embedder-Policy': productionHeaders['Cross-Origin-Embedder-Policy'] ?? 'require-corp',
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // In worker mode the PaddleOCR.js SDK runs OpenCV.js and ONNX Runtime inside its own prebuilt worker bundle.
    // Its main-thread entry still imports both; these stand-ins keep ~10 MB of OpenCV.js and a second 25 MB copy of
    // the ONNX Runtime WebAssembly out of the app (see src/ocr/main-thread-stubs/ and design.md, "Bundling").
    alias: [
      { find: /^@techstark\/opencv-js$/, replacement: '/src/ocr/main-thread-stubs/opencv.ts' },
      { find: /^onnxruntime-web$/, replacement: '/src/ocr/main-thread-stubs/onnxruntime-web.ts' },
    ],
  },
  optimizeDeps: {
    // The SDK finds its worker with `new URL('./assets/worker-entry-….js', import.meta.url)`, which pre-bundling
    // would break in dev. Its CommonJS helpers are pre-bundled instead.
    exclude: ['@paddleocr/paddleocr-js'],
    include: ['@paddleocr/paddleocr-js > js-yaml', '@paddleocr/paddleocr-js > clipper-lib'],
  },
  server: { headers: devHeaders },
  preview: { headers: productionHeaders },
});
