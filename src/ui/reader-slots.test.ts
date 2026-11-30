// Step 12b R7: Cancel keeps the last read. A fake reader replays the order of CertificateReader: pick an image (make
// room), prepare it (async), then read; Cancel or "Back to the last certificate" at any point.
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bringBack, isTheLast, leaveBehind, makeRoom } from './reader-slots';
import type { SlotRules } from './reader-slots';

interface Img {
  name: string;
}
interface Read {
  image: Img | null;
  fields: string | null; // the corrected details, as one string
}

function reader() {
  const released: string[] = [];
  const rules: SlotRules<Read, Img> = {
    finished: (read) => read.image !== null && read.fields !== null,
    imageOf: (read) => read.image,
    letGo: (read) => {
      if (read.image !== null) released.push(read.image.name);
    },
  };
  let current: Read = { image: null, fields: null };
  let last: Read | null = null;
  return {
    released,
    get current() {
      return current;
    },
    get last() {
      return last;
    },
    /** The read finishes, or is corrected: same image (the reader keeps its LoadedImage), new details. */
    finish(name: string, fields: string) {
      current = { image: current.image?.name === name ? current.image : { name }, fields };
    },
    /** A new image is picked: room is made before it is prepared. */
    pick() {
      last = makeRoom(current, last, rules);
    },
    /** The new image is ready (prepared); the read starts. */
    prepared(name: string) {
      leaveBehind(current, last, rules);
      current = { image: { name }, fields: null };
    },
    cancel() {
      const back = bringBack(current, last, rules);
      last = null;
      current = back ?? { image: null, fields: null };
    },
    isTheLast: () => isTheLast(current, last, rules),
  };
}

describe('R7: Cancel keeps the last read', () => {
  it('brings the corrected read back when Cancel is pressed while the new image is still being prepared', () => {
    const r = reader();
    r.finish('kane.jpg', 'Margaret W. Kane, corrected');
    r.pick();
    expect(r.last?.fields).toBe('Margaret W. Kane, corrected');
    r.cancel(); // before the new image was prepared
    expect(r.current).toEqual({ image: { name: 'kane.jpg' }, fields: 'Margaret W. Kane, corrected' });
    expect(r.released).toEqual([]); // nothing of the kept read was let go
  });

  it('brings it back when Cancel is pressed during the new read, and lets the new image go', () => {
    const r = reader();
    r.finish('kane.jpg', 'corrected');
    r.pick();
    r.prepared('burke.jpg');
    r.cancel();
    expect(r.current.image?.name).toBe('kane.jpg');
    expect(r.current.fields).toBe('corrected');
    expect(r.released).toEqual(['burke.jpg']);
  });

  it('keeps one last read: a third pick lets the oldest go', () => {
    const r = reader();
    r.finish('a.jpg', 'A');
    r.pick();
    r.prepared('b.jpg');
    r.finish('b.jpg', 'B');
    r.pick();
    expect(r.released).toEqual(['a.jpg']);
    expect(r.last?.fields).toBe('B');
  });

  it('lets an unfinished read go only once the new image is ready, and never twice', () => {
    const r = reader();
    r.prepared('failed.jpg'); // a read that failed: no details
    r.pick();
    expect(r.released).toEqual([]);
    r.prepared('next.jpg');
    expect(r.released).toEqual(['failed.jpg']);
    r.cancel();
    expect(r.released).toEqual(['failed.jpg', 'next.jpg']);
    expect(r.current.image).toBeNull();
  });

  it('knows when the read on screen is the kept one (the new image could not be opened)', () => {
    const r = reader();
    r.finish('kane.jpg', 'corrected');
    r.pick();
    expect(r.isTheLast()).toBe(true);
  });

  it('never lets go of a read that can still come back, and every image at most once', () => {
    const step = fc.oneof(
      fc.constant({ kind: 'finish' as const }),
      fc.constant({ kind: 'pick' as const }),
      fc.constant({ kind: 'prepared' as const }),
      fc.constant({ kind: 'cancel' as const }),
    );
    fc.assert(
      fc.property(fc.array(step, { maxLength: 25 }), (steps) => {
        const r = reader();
        let n = 0;
        for (const s of steps) {
          if (s.kind === 'finish' && r.current.image !== null) r.finish(r.current.image.name, `details ${n}`);
          if (s.kind === 'pick') r.pick();
          if (s.kind === 'prepared') r.prepared(`image-${++n}`);
          if (s.kind === 'cancel') r.cancel();
          const kept = [r.current.image?.name, r.last?.image?.name].filter((name) => name !== undefined);
          for (const name of kept) expect(r.released).not.toContain(name);
          expect(new Set(r.released).size).toBe(r.released.length);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('is wired so: the reader makes room before it prepares the image', () => {
    const source = readFileSync(fileURLToPath(new URL('./CertificateReader.tsx', import.meta.url)), 'utf8');
    const room = source.indexOf('makeRoom(snapshotRef.current, previousRef.current, SLOTS)');
    const prepare = source.indexOf('await createImageBitmap(blob)');
    expect(room).toBeGreaterThan(0);
    expect(prepare).toBeGreaterThan(room);
    expect(source.match(/bringBack\(snapshotRef\.current, previousRef\.current, SLOTS\)/g)).toHaveLength(2);
  });
});
