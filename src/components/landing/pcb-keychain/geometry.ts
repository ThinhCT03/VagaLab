/**
 * Geometry for the VL-K1 keychain illustration. Board units are 0.1 mm (320 × 560 = 32 × 56 mm).
 * This is a visual concept, not a validated electrical layout: the antenna is decorative artwork.
 * Pure functions only, shared by the server-rendered SVG and the client overlays.
 */

export type Point = { x: number; y: number };
/** Affine matrix [a, b, c, d, e, f] as in SVG: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Affine = readonly [number, number, number, number, number, number];

export const BOARD = { w: 320, h: 560, radius: 34, chamfer: 56 } as const;
export const HOLE = { cx: 62, cy: 62, drill: 23, ring: 37 } as const;
export const ANTENNA = { x0: 28, y0: 150, x1: 292, y1: 534, turns: 5, width: 9, pitch: 16, radius: 72 } as const;

/** Illustration canvas (viewBox) and board placement. */
export const ART = { w: 600, h: 700, centerX: 300, centerY: 330 } as const;
export const PRESENTATION_ROTATION_DEG = -9;
export const PRESENTATION_FORESHORTEN = 0.94;
/** Board thickness as seen on screen, in art units (1.6 mm FR4 is a prototype variable). */
export const EDGE_DEPTH = 14;

// ---------- affine helpers ----------

export function multiply(m: Affine, n: Affine): Affine {
  const [a1, b1, c1, d1, e1, f1] = m;
  const [a2, b2, c2, d2, e2, f2] = n;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

export const translate = (x: number, y: number): Affine => [1, 0, 0, 1, x, y];
export const scale = (sx: number, sy: number): Affine => [sx, 0, 0, sy, 0, 0];
export function rotate(deg: number): Affine {
  const r = (deg * Math.PI) / 180;
  return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
}

export function apply(m: Affine, p: Point): Point {
  return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] };
}

/** Board → art transform: centre, rotate, then foreshorten vertically (board tilted away from the viewer). */
export const PRESENTATION: Affine = [
  translate(ART.centerX, ART.centerY),
  scale(1, PRESENTATION_FORESHORTEN),
  rotate(PRESENTATION_ROTATION_DEG),
  translate(-BOARD.w / 2, -BOARD.h / 2),
].reduce((acc, m) => multiply(acc, m));

export function toSvgMatrix(m: Affine): string {
  return `matrix(${m.map((v) => Number(v.toFixed(5))).join(" ")})`;
}

/** Board point → percentage of the art box, for positioning HTML overlays. */
export function project(p: Point): { left: number; top: number } {
  const q = apply(PRESENTATION, p);
  return { left: (q.x / ART.w) * 100, top: (q.y / ART.h) * 100 };
}

/** A screen-space offset expressed in board units, used to draw thickness under the transform. */
export function screenOffsetInBoard(dx: number, dy: number): Point {
  const [a, b, c, d] = PRESENTATION;
  const det = a * d - b * c;
  return { x: (d * dx - c * dy) / det, y: (-b * dx + a * dy) / det };
}

// ---------- outlines and paths ----------

const f = (n: number) => Number(n.toFixed(2));

/** Rounded board with a 45° chamfer on the top-right corner (shared with the brand symbol). */
export function boardOutlinePath(): string {
  const { w, h, radius: r, chamfer: c } = BOARD;
  return [
    `M${r} 0`,
    `H${w - c}`,
    `L${w} ${c}`,
    `V${h - r}`,
    `A${r} ${r} 0 0 1 ${w - r} ${h}`,
    `H${r}`,
    `A${r} ${r} 0 0 1 0 ${h - r}`,
    `V${r}`,
    `A${r} ${r} 0 0 1 ${r} 0`,
    "Z",
  ].join(" ");
}

/** Circle as a path, drawn counter-clockwise so it cuts a hole with fill-rule evenodd. */
export function circlePath(cx: number, cy: number, r: number): string {
  return `M${f(cx + r)} ${f(cy)} A${r} ${r} 0 1 0 ${f(cx - r)} ${f(cy)} A${r} ${r} 0 1 0 ${f(cx + r)} ${f(cy)} Z`;
}

/** Centre-line vertices of a rectangular spiral, outermost turn first. Each turn steps inward by one pitch. */
export function antennaVertices(): Point[] {
  const { x0, y0, x1, y1, turns, pitch } = ANTENNA;
  const points: Point[] = [{ x: x0, y: y1 }];
  for (let i = 0; i < turns; i++) {
    const left = x0 + i * pitch;
    const right = x1 - i * pitch;
    const top = y0 + i * pitch;
    const bottom = y1 - i * pitch;
    points.push({ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left + pitch, y: bottom });
  }
  return points;
}

/** Polyline with rounded interior corners (quadratic joins), radius clamped to half of each segment. */
export function roundedPolylinePath(points: readonly Point[], radius: (cornerIndex: number) => number): string {
  if (points.length < 2) return "";
  const first = points[0]!;
  let d = `M${f(first.x)} ${f(first.y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    const next = points[i + 1]!;
    const inLen = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const outLen = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.max(0, Math.min(radius(i), inLen / 2, outLen / 2));
    const a = { x: curr.x - ((curr.x - prev.x) / inLen) * r, y: curr.y - ((curr.y - prev.y) / inLen) * r };
    const b = { x: curr.x + ((next.x - curr.x) / outLen) * r, y: curr.y + ((next.y - curr.y) / outLen) * r };
    d += ` L${f(a.x)} ${f(a.y)} Q${f(curr.x)} ${f(curr.y)} ${f(b.x)} ${f(b.y)}`;
  }
  const last = points[points.length - 1]!;
  return `${d} L${f(last.x)} ${f(last.y)}`;
}

/** Antenna centre-line path. Corner radius shrinks by one pitch per turn. */
export function antennaPath(): string {
  const { radius, pitch } = ANTENNA;
  return roundedPolylinePath(antennaVertices(), (i) => Math.max(6, radius - Math.floor((i - 1) / 4) * pitch));
}

export function antennaTerminals(): { outer: Point; inner: Point } {
  const v = antennaVertices();
  return { outer: v[0]!, inner: v[v.length - 1]! };
}

/** Board-space anchor points used by overlays and callouts. */
export const ANCHORS = {
  hole: { x: HOLE.cx + HOLE.ring * 0.7, y: HOLE.cy + HOLE.ring * 0.7 },
  antennaCenter: { x: 160, y: 342 },
  antennaEdge: { x: ANTENNA.x1, y: 300 },
  brandArt: { x: 160, y: 268 },
  ic: { x: 160, y: 380 },
  led: { x: 196, y: 440 },
} as const satisfies Record<string, Point>;
