import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { FIELD_KEYS, REVIEW_THRESHOLD, boxFromDrag, polyToBox } from '../core/certificate';
import type { Box, CertificateFields, FieldKey, OcrLine, Point } from '../core/certificate';
import { certificateReaderCopy as copy } from '../content/certificate-reader';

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
  onSelect: (key: FieldKey) => void;
  onBoxDrawn: (box: Box) => void;
  onCancelDrawing: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The certificate with an outline around each answer; in draw mode, a drag draws the box to re-read. */
export function CertificateImage(props: CertificateImageProps) {
  const { url, width, height, name, fields, lines, selected, drawingKey, onSelect, onBoxDrawn, onCancelDrawing } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ start: Point; end: Point; pointerId: number } | null>(null);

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

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (drawingKey === null || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = toImagePoint(event);
    setDrag({ start: point, end: point, pointerId: event.pointerId });
  }

  function onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    setDrag({ ...drag, end: toImagePoint(event) });
  }

  function onPointerUp(event: ReactPointerEvent<SVGSVGElement>) {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    const box = boxFromDrag(drag.start, toImagePoint(event));
    setDrag(null);
    onBoxDrawn(box);
  }

  const dragBox = drag === null ? null : boxFromDrag(drag.start, drag.end);
  const lowScoreLines = lines.filter((line) => line.score < REVIEW_THRESHOLD).map((line) => polyToBox(line.poly));
  const drawingTitle = drawingKey === null ? '' : copy.fields.titles[drawingKey];

  return (
    <figure>
      <figcaption className="mb-2 font-display text-xl">{copy.image.heading}</figcaption>
      <div className="relative overflow-hidden rounded-md border border-rule bg-card">
        <img src={url} alt={copy.image.alt(name)} width={width} height={height} className="block h-auto w-full" />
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
          onPointerCancel={() => setDrag(null)}
        >
          {lowScoreLines.map((box, i) => (
            <rect
              key={`line-${i}`}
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
            FIELD_KEYS.map((key) => {
              const field = fields[key];
              if (field.box === undefined) return null;
              const isSelected = key === selected;
              return (
                <rect
                  key={key}
                  x={field.box.x}
                  y={field.box.y}
                  width={field.box.w}
                  height={field.box.h}
                  fill={isSelected ? 'var(--ghost)' : 'transparent'}
                  fillOpacity={isSelected ? 0.18 : 0}
                  stroke={field.needsReview ? 'var(--warning)' : 'var(--ghost)'}
                  strokeWidth={isSelected ? 4 : 2}
                  strokeDasharray={field.needsReview ? '8 5' : undefined}
                  vectorEffect="non-scaling-stroke"
                  style={{ cursor: drawingKey === null ? 'pointer' : 'crosshair' }}
                  onClick={() => drawingKey === null && onSelect(key)}
                />
              );
            })}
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
      <p aria-live="assertive" className={drawingKey === null ? 'sr-only' : 'mt-2 rounded-md bg-ghost-soft px-3 py-2'}>
        {drawingKey === null ? '' : copy.image.drawing(drawingTitle)}
      </p>
    </figure>
  );
}
