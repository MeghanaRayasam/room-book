/**
 * RoomBook mark: a rounded room outline with a door gap on the left and a
 * table bar across the middle. Uses currentColor, so it follows the text colour.
 * Usage: <BrandMark className="size-6 text-primary" />
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 11V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-4" />
      <path d="M7 12h10" />
    </svg>
  );
}
