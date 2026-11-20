# OCR output of the 20 test certificates

`pp-ocrv5-mobile-en/` holds one JSON file per certificate in `../certificates/`, with the same base name.

How these files were made:
- read in Chrome by the app's own engine on 2026-11-20;
- PaddleOCR.js 0.4.2 in its Web Worker, WebAssembly backend;
- models `PP-OCRv5_mobile_det` + `en_PP-OCRv5_mobile_rec`;
- the text detector looks at the page at most 1920 px on its longest side.

Each file is `{ source, engine, captured, width, height, lines }`. `lines` is the `OcrLine[]` that `locateFields` receives in the app: `{ poly: [[x, y], …], text, score }` in image pixels.

They let the field-locating rules be tested on real OCR output in Node, without a browser. Do not edit them by hand. To compare models or settings, capture a new folder next to this one.
