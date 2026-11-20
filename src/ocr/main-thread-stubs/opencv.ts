// Stand-in for @techstark/opencv-js on the main thread (aliased in vite.config.ts).
// In worker mode the SDK runs OpenCV.js inside its own prebuilt worker bundle, which keeps the real library; the main
// thread never calls it. Without this stand-in the app bundle would carry ~10 MB of OpenCV.js and start its
// WebAssembly on the main thread for nothing. If anything ever does call it, it fails loudly instead of hanging.
function unavailable(): never {
  throw new Error('OpenCV.js is only available inside the OCR worker (worker: true).');
}

const opencvStandIn = Object.freeze({
  get Mat(): never {
    return unavailable();
  },
  get imread(): never {
    return unavailable();
  },
});

export default opencvStandIn;
