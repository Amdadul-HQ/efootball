/*
  Original stencil-and-spray artwork, drawn in SVG. These are generic players in
  football poses, not portraits of anyone, so there is nothing to license.
*/

type Point = [number, number];
type Pose = {
  head: Point; neck: Point; hip: Point;
  elbowL: Point; handL: Point; elbowR: Point; handR: Point;
  kneeL: Point; footL: Point; kneeR: Point; footR: Point;
  ball?: Point;
  drips: [number, number, number][]; // x, y, length
};

// Coordinates live in a 200 x 260 box, y pointing down.
const POSES = {
  strike: {
    head: [88, 40], neck: [92, 60], hip: [100, 128],
    elbowL: [62, 80], handL: [40, 62], elbowR: [120, 86], handR: [146, 98],
    kneeL: [88, 180], footL: [80, 234], kneeR: [140, 152], footR: [176, 130],
    ball: [186, 98],
    drips: [[80, 236, 22], [146, 100, 30], [100, 132, 16]],
  },
  sprint: {
    head: [120, 42], neck: [113, 62], hip: [96, 130],
    elbowL: [138, 86], handL: [152, 62], elbowR: [86, 94], handR: [62, 112],
    kneeL: [70, 172], footL: [38, 198], kneeR: [130, 162], footR: [122, 210],
    ball: [156, 232],
    drips: [[122, 212, 30], [38, 200, 18], [62, 114, 24]],
  },
  roar: {
    head: [100, 46], neck: [100, 66], hip: [100, 136],
    elbowL: [60, 56], handL: [42, 18], elbowR: [140, 56], handR: [158, 18],
    kneeL: [84, 186], footL: [76, 240], kneeR: [118, 186], footR: [126, 240],
    drips: [[76, 242, 16], [126, 242, 10], [60, 60, 26]],
  },
  fly: {
    head: [42, 162], neck: [60, 150], hip: [106, 120],
    elbowL: [52, 188], handL: [40, 216], elbowR: [86, 172], handR: [102, 194],
    kneeL: [146, 130], footL: [178, 152], kneeR: [140, 84], footR: [168, 46],
    ball: [182, 24],
    drips: [[40, 218, 24], [102, 196, 14], [178, 154, 28]],
  },
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

const SPLATTER: [number, number, number][] = [
  [18, 30, 2.4], [30, 52, 1.2], [184, 200, 2], [170, 222, 1.1], [12, 150, 1.6], [26, 236, 2.2], [150, 16, 1.4], [192, 60, 1],
];

const path = (...points: Point[]) => points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");

/** Filters shared by every stencil on the page: rough sprayed edges, and a soft overspray mist. */
export function StencilDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <defs>
        <filter id="stencil-spray" x="-20%" y="-20%" width="140%" height="150%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="grain" />
          <feDisplacementMap in="SourceGraphic" in2="grain" scale="4.5" />
        </filter>
        <filter id="stencil-mist" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
        <filter id="wall-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="3" seed="11" />
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.09 0" />
        </filter>
      </defs>
    </svg>
  );
}

/** The figure itself, as an SVG group, so it can sit inside a larger composition. */
export function StencilFigure({ pose, color = "#f4f6f1" }: { pose: PoseName; color?: string }) {
  const p: Pose = POSES[pose];
  const body = (
    <g stroke={color} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d={path(p.neck, p.hip)} strokeWidth="32" />
      <path d={path(p.neck, p.elbowL, p.handL)} strokeWidth="11" />
      <path d={path(p.neck, p.elbowR, p.handR)} strokeWidth="11" />
      <path d={path(p.hip, p.kneeL, p.footL)} strokeWidth="15" />
      <path d={path(p.hip, p.kneeR, p.footR)} strokeWidth="15" />
      <circle cx={p.head[0]} cy={p.head[1]} r="15" fill={color} stroke="none" />
      {p.ball && <circle cx={p.ball[0]} cy={p.ball[1]} r="10" strokeWidth="4" />}
    </g>
  );
  return (
    <g>
      <g filter="url(#stencil-mist)" opacity="0.22">
        {body}
      </g>
      <g filter="url(#stencil-spray)">
        {body}
        {p.drips.map(([x, y, length]) => (
          <rect key={`${x}-${y}`} x={x - 1.6} y={y} width="3.2" height={length} rx="1.6" fill={color} />
        ))}
        {SPLATTER.map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={color} />
        ))}
      </g>
    </g>
  );
}

/** A sprayed wall: three stencilled players around a dripping shout. */
export function StreetBanner({ shout = "গোওওল!" }: { shout?: string }) {
  return (
    <svg viewBox="0 0 1200 330" className="block w-full rounded-md" role="img" aria-label={`দেয়ালে স্প্রে করা গ্রাফিতি: ${shout}`}>
      <rect width="1200" height="330" fill="#0d1210" />
      {/* brick courses, barely there */}
      <g stroke="#f4f6f1" strokeOpacity="0.045" strokeWidth="2">
        {Array.from({ length: 7 }, (_, row) => (
          <g key={row}>
            <line x1="0" y1={row * 48 + 24} x2="1200" y2={row * 48 + 24} />
            {Array.from({ length: 11 }, (_, i) => (
              <line key={i} x1={i * 120 + (row % 2 ? 60 : 0)} y1={row * 48 - 24} x2={i * 120 + (row % 2 ? 60 : 0)} y2={row * 48 + 24} />
            ))}
          </g>
        ))}
      </g>
      <rect width="1200" height="330" filter="url(#wall-grain)" />

      {/* yellow overspray behind the shout */}
      <ellipse cx="600" cy="170" rx="330" ry="110" fill="#ffd23f" opacity="0.16" filter="url(#stencil-mist)" />
      <g filter="url(#stencil-spray)" fill="#ffd23f">
        <text x="600" y="236" textAnchor="middle" fontSize="218" className="display">
          {shout}
        </text>
        {[[392, 240, 44], [520, 244, 70], [676, 240, 34], [790, 246, 58]].map(([x, y, length]) => (
          <rect key={x} x={x} y={y} width="7" height={length} rx="3.5" />
        ))}
        {[[300, 70, 5], [330, 104, 2.5], [900, 80, 4], [872, 58, 2], [948, 250, 3], [262, 262, 3.5]].map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
        ))}
      </g>

      <g transform="translate(34 34)">
        <StencilFigure pose="strike" />
      </g>
      <g transform="translate(960 30)">
        <StencilFigure pose="fly" />
      </g>
      {/* a sprayed shirt number and an arrow, like tags on a wall */}
      <g filter="url(#stencil-spray)" fill="none" stroke="#e5332a" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M248 290 H 330 M 310 272 L 332 290 L 310 308" />
        <path d="M900 292 q 20 -22 44 0 t 44 0" />
      </g>
    </svg>
  );
}
