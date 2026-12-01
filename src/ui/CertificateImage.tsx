import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { FIELD_KEYS, REVIEW_THRESHOLD, boxFromDrag, polyToBox } from '../core/certificate';
import type { Box, CertificateFields, FieldKey, OcrLine, Point } from '../core/certificate';
import { certificateReaderCopy as copy } from '../content/certificate-reader';
import { Disclosure } from './motion';

interface CertificateImageProps {
  url: string;
  width: number;
  height: number;
  name: string;
  fields: CertificateFields | null;
  lines: readonly OcrLine[];
  selected: FieldKey | null;
  /** The field the user is drawing a box for (draw mode), or null. */
  drawingKey: FieldKey | null;
  /** The box being re-read now: it gets a moving dashed outline (Step 10, I). */
  rereadBox?: Box | null;
  /**
   * Step 13 W2: a new read rising off the paper: each detail's time (ms) from the start of the scan, and the scan's
   * top and bottom as fractions of the image. Null shows the boxes as Step 10's J.
   */
  rise?: { at: Partial<Record<FieldKey, number>>; from: number; to: number; lead: number } | null;
  onSelect: (key: FieldKey) => void;
  onBoxDrawn: (box: Box) => void;
  onCancelDrawing: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The certificate with an outline around each answer; in draw mode, a drag draws the box to re-read. */
export function CertificateImage(props: CertificateImageProps) {
  const { url, width, height, name, fields, lines, selected, drawingKey, rereadBox = null, rise = null, onSelect, onBoxDrawn, onCancelDrawing } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ start: Point; end: Point; pointerId: number } | null>(null);
  // L: pointer moves update the box at most once per animation frame, following the pointer 1:1.
  const pendingEnd = useRef<Point | null>(null);
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Esc cancels drawing (keyboard users fix a field by typing instead).
  useEffect(() => {
    if (drawingKey === null) {
      setDrag(null);
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrag(null);
        onCancelDrawing();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawingKey, onCancelDrawing]);

  function toImagePoint(event: ReactPointerEvent<SVGSVGElement>): Point {
    const rect = (svgRef.current as SVGSVGElement).getBoundingClientRect();
    const x = rect.width > 0 ? ((event.clientX - rect.left) / rect.width) * width : 0;
    const y = rect.height > 0 ? ((event.clientY - rect.top) / rect.height) * height : 0;
    return [clamp(x, 0, width), clamp(y, 0, height)];
  }

  function stopFrame() {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    pendingEnd.current = null;
  }

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (drawingKey === null || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = toImagePoint(event);
    stopFrame();
    setDrag({ start: point, end: point, pointerId: event.pointerId });
  }

  function onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    pendingEnd.current = toImagePoint(event);
    if (frame.current !== 0) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const end = pendingEnd.current;
      pendingEnd.current = null;
      if (end !== null) setDrag((current) => (current === null ? current : { ...current, end }));
    });
  }

  function onPointerUp(event: ReactPointerEvent<SVGSVGElement>) {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    stopFrame();
    const box = boxFromDrag(drag.start, toImagePoint(event));
    setDrag(null);
    onBoxDrawn(box);
  }

  const dragBox = drag === null ? null : boxFromDrag(drag.start, drag.end);
  const lowScoreLines = lines.filter((line) => line.score < REVIEW_THRESHOLD).map((line) => polyToBox(line.poly));
  const drawingTitle = drawingKey === null ? '' : copy.fields.titles[drawingKey];
  const drawingText = drawingKey === null ? '' : copy.image.drawing(drawingTitle);

  return (
    <figure>
      <figcaption className="mb-2 text-xl">{copy.image.heading}</figcaption>
      <div className="relative overflow-hidden rounded-md border border-rule bg-card">
        <img src={url} alt={copy.image.alt(name)} width={width} height={height} className="block h-auto w-full" />
        {/* Step 13 W2: one cool line passes once over the details, top to bottom. */}
        {rise !== null && (
          <div
            aria-hidden="true"
            className="rise-scan"
            style={{ '--scan-from': `${(rise.from * 100).toFixed(2)}%`, '--scan-to': `${(rise.to * 100).toFixed(2)}%`, '--rise-lead': `${rise.lead}ms` } as CSSProperties}
          />
        )}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          style={{ touchAction: drawingKey === null ? 'auto' : 'none', cursor: drawingKey === null ? 'default' : 'crosshair' }}
          aria-hidden="true"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            stopFrame();
            setDrag(null);
          }}
        >
          {lowScoreLines.map((box, i) => (
            <rect
              key={`line-${i}`}
              className="motion-stagger-fade"
              style={{ '--motion-i': 0 } as CSSProperties}
              x={box.x}
              y={box.y}
              width={box.w}
              height={box.h}
              fill="none"
              stroke="var(--warning)"
              strokeOpacity={0.6}
              strokeWidth={1}
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {fields !== null &&
            FIELD_KEYS.map((key, index) => {
              const field = fields[key];
              if (field.box === undefined) return null;
              const isSelected = key === selected;
              const at = rise?.at[key];
              // B: the selected box changes fill and stroke width in --motion-quick (`.motion-colors` + SVG paint).
              // Step 13 W2: while a new read rises, each box comes in when the scan reaches it, with a short glow.
              return (
                <g key={key}>
                {at !== undefined && (
                  <rect
                    className="rise-glow"
                    x={field.box.x}
                    y={field.box.y}
                    width={field.box.w}
                    height={field.box.h}
                    style={{ '--rise-at': `${Math.round(at)}ms` } as CSSProperties}
                  />
                )}
                <rect
                  className={at === undefined ? 'cert-field-box motion-stagger-fade' : 'cert-field-box rise-box'}
                  x={field.box.x}
                  y={field.box.y}
                  width={field.box.w}
                  height={field.box.h}
                  stroke={field.needsReview ? 'var(--warning)' : 'var(--ghost)'}
                  strokeDasharray={field.needsReview ? '8 5' : undefined}
                  vectorEffect="non-scaling-stroke"
                  style={
                    {
                      '--motion-i': index,
                      ...(at === undefined ? {} : { '--rise-at': `${Math.round(at)}ms` }),
                      fill: isSelected ? 'var(--ghost)' : 'transparent',
                      fillOpacity: isSelected ? 0.18 : 0,
                      strokeWidth: isSelected ? 4 : 2,
                      cursor: drawingKey === null ? 'pointer' : 'crosshair',
                    } as CSSProperties
                  }
                  onClick={() => drawingKey === null && onSelect(key)}
                />
                </g>
              );
            })}
          {rereadBox !== null && (
            <rect
              className="motion-marching"
              x={rereadBox.x}
              y={rereadBox.y}
              width={rereadBox.w}
              height={rereadBox.h}
              fill="none"
              stroke="var(--ghost)"
              strokeWidth={3}
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {dragBox !== null && (
            <rect
              x={dragBox.x}
              y={dragBox.y}
              width={dragBox.w}
              height={dragBox.h}
              fill="var(--ghost)"
              fillOpacity={0.15}
              stroke="var(--ghost)"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      </div>
      <p className="mt-2 text-sm text-ink-soft">{copy.image.legend}</p>
      {/* The live region stays mounted for screen readers; the visible instruction expands in under the image (C). */}
      <p aria-live="assertive" className="sr-only">
        {drawingText}
      </p>
      <Disclosure open={drawingKey !== null}>
        {drawingKey !== null && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md bg-ghost-soft px-3 py-2">
            <p aria-hidden="true">{drawingText}</p>
            {/* N6: its own Cancel, so a phone needs no keyboard. */}
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-md border border-rule bg-page px-4 py-2 text-ink hover:border-ink"
              onClick={() => {
                setDrag(null);
                onCancelDrawing();
              }}
            >
              {copy.progress.cancel}
            </button>
          </div>
        )}
      </Disclosure>
    </figure>
  );
}
