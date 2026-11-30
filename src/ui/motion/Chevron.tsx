/**
 * Step 12 B3: the small chevron of a control that opens a panel. It turns (`--motion-quick`) when its control has
 * `aria-expanded="true"`; it must be a direct child of that control (`.chevron` in src/motion.css). Decorative.
 */
export function Chevron() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" className="chevron">
      <path d="M4 6 8 10 12 6" />
    </svg>
  );
}
