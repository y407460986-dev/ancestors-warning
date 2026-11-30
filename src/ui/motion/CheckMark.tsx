/** A small tick whose stroke draws in when it mounts (`.check-mark` in src/motion.css). Decorative. */
export function CheckMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 16 16"
      className={className === undefined || className === '' ? 'check-mark' : `check-mark ${className}`}
    >
      <path d="M3 8.5 6.5 12 13 4.5" pathLength={1} />
    </svg>
  );
}
