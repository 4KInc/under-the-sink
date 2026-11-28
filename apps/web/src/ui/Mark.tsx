/** The app mark: a hazard diamond (the shape on the labels) holding a drop. */
export function Mark({ size = 40 }: { size?: number }) {
  return (
    <svg class="mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect
        x="10"
        y="10"
        width="28"
        height="28"
        rx="4"
        transform="rotate(45 24 24)"
        fill="var(--paper)"
        stroke="currentColor"
        stroke-width="3"
      />
      <path
        d="M24 13.5c4.2 6 7 9.6 7 13.2a7 7 0 0 1-14 0c0-3.6 2.8-7.2 7-13.2z"
        fill="var(--accent)"
      />
    </svg>
  );
}
