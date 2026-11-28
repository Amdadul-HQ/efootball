/** A flat football, drawn once and reused (loader, penalty game, footer). */
export function Ball({ size = 24, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" className={className} aria-hidden="true">
      <BallShape />
    </svg>
  );
}

export function BallShape() {
  return (
    <g>
      <circle r="11.4" fill="#f6f8f2" stroke="#10231a" strokeWidth="1.2" />
      <path d="M0 -4.6 4.4 -1.4 2.7 3.7 -2.7 3.7 -4.4 -1.4Z" fill="#10231a" />
      <path
        d="M0 -4.6V-11M4.4 -1.4 10.4 -3.6M2.7 3.7 6.6 9M-2.7 3.7-6.6 9M-4.4 -1.4-10.4 -3.6"
        stroke="#10231a"
        strokeWidth="1.2"
        fill="none"
      />
    </g>
  );
}
