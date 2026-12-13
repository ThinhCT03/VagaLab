/**
 * Geometry for the VagaLab Signature NFC Card illustration (concept slides, Rev 1.0).
 * Board units are 0.1 mm: 856 × 540 = 85.6 × 54 mm, ID-1 card size. Every dimension is a design
 * target, not a fabrication drawing, and the routing is artwork, not a validated electrical layout.
 * Pure functions only, shared by the server-rendered SVG, the client overlays and unit tests.
 */

export type Point = { x: number; y: number };
/** Affine matrix [a, b, c, d, e, f] as in SVG: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Affine = readonly [number, number, number, number, number, number];

/** 85.6 × 54 mm, R3 mm corners. */
export const BOARD = { w: 856, h: 540, radius: 30 } as const;

/** Four Ø2.2 mm NPTH holes for the optional acrylic sandwich, plus a solder-mask keep-out ring. */
export const MOUNT_HOLES: readonly Point[] = [
  { x: 40, y: 40 },
  { x: 816, y: 40 },
  { x: 40, y: 500 },
  { x: 816, y: 500 },
];
export const MOUNT_DRILL = 11;
export const MOUNT_KEEPOUT = 17;

/** One Ø5–6 mm NPTH keyring hole, top-left on the front (top-right when the card is turned over). */
export const KEY_HOLE = { cx: 96, cy: 98, drill: 29, keepout: 37 } as const;

/** NFC touch zone: concentric ENIG rings around a dark panel that carries the tap prompt. */
export const NFC_ZONE = { cx: 676, cy: 318, half: 148, rings: 4, pitch: 16, width: 5, radius: 46 } as const;

/** Component placement (part centres). */
export const PARTS = {
  ic: { x: 448, y: 322 },
  c1: { x: 374, y: 306 },
  c2: { x: 374, y: 340 },
  r1: { x: 634, y: 98 },
  r2: { x: 670, y: 98 },
  led: { x: 740, y: 98 },
} as const satisfies Record<string, Point>;

/** Illustration canvas (viewBox) and the card's placement on it. */
export const ART = { w: 1000, h: 780, centerX: 500, centerY: 390 } as const;
export const PRESENTATION_SCALE = 1;
export const PRESENTATION_ROTATION_DEG = -7;
/** Vertical foreshortening: the card lies on a surface, tilted away from the viewer. */
export const PRESENTATION_FORESHORTEN = 0.84;
/** Board thickness as seen on screen, in art units (1.6 mm FR4). */
export const EDGE_DEPTH = 12;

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

/** Board → art transform: centre, scale and foreshorten on screen, rotate, then centre the board. */
export const PRESENTATION: Affine = [
  translate(ART.centerX, ART.centerY),
  scale(PRESENTATION_SCALE, PRESENTATION_SCALE * PRESENTATION_FORESHORTEN),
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

// ---------- outlines and paths ----------

const f = (n: number) => Number(n.toFixed(2));

export function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  return [
    `M${f(x + r)} ${f(y)}`,
    `H${f(x + w - r)}`,
    `A${r} ${r} 0 0 1 ${f(x + w)} ${f(y + r)}`,
    `V${f(y + h - r)}`,
    `A${r} ${r} 0 0 1 ${f(x + w - r)} ${f(y + h)}`,
    `H${f(x + r)}`,
    `A${r} ${r} 0 0 1 ${f(x)} ${f(y + h - r)}`,
    `V${f(y + r)}`,
    `A${r} ${r} 0 0 1 ${f(x + r)} ${f(y)}`,
    "Z",
  ].join(" ");
}

export function boardOutlinePath(): string {
  return roundedRectPath(0, 0, BOARD.w, BOARD.h, BOARD.radius);
}

/** Circle as a path, drawn counter-clockwise so it cuts a hole with fill-rule evenodd. */
export function circlePath(cx: number, cy: number, r: number): string {
  return `M${f(cx + r)} ${f(cy)} A${r} ${r} 0 1 0 ${f(cx - r)} ${f(cy)} A${r} ${r} 0 1 0 ${f(cx + r)} ${f(cy)} Z`;
}

/** Board outline with every drilled hole cut out. `mirror` gives the rear-side hole positions. */
export function boardWithHolesPath(mirror = false): string {
  const key = mirror ? BOARD.w - KEY_HOLE.cx : KEY_HOLE.cx;
  return [
    boardOutlinePath(),
    circlePath(key, KEY_HOLE.cy, KEY_HOLE.drill),
    ...MOUNT_HOLES.map((h) => circlePath(h.x, h.y, MOUNT_DRILL)),
  ].join(" ");
}

export type NfcRing = { x: number; y: number; size: number; radius: number };

/** Concentric ring centre-lines, outermost first. Each ring steps inward by one pitch. */
export function nfcRings(): NfcRing[] {
  const { cx, cy, half, rings, pitch, radius } = NFC_ZONE;
  return Array.from({ length: rings }, (_, i) => {
    const h = half - i * pitch;
    return { x: cx - h, y: cy - h, size: h * 2, radius: Math.max(8, radius - i * pitch) };
  });
}

/** Dark panel inside the innermost ring that carries the "NFC · TAP HERE" prompt. */
export function nfcPanel(): NfcRing {
  const { cx, cy, half, rings, pitch, radius } = NFC_ZONE;
  const h = half - rings * pitch - 6;
  return { x: cx - h, y: cy - h, size: h * 2, radius: Math.max(8, radius - rings * pitch) };
}

/**
 * Exposed ENIG artwork traces (centre-lines), routed at 0° and 45° only. Purely decorative.
 * Each route may start or end on a pad; `pads` lists the round pads drawn on top.
 */
export const ROUTES: readonly { d: string; pads: readonly Point[] }[] = [
  // Diagonal bus from the top edge, passing between the wordmark and the NFC zone.
  { d: "M52 214 H112 L128 198 H262 L318 254 H392 L646 0", pads: [{ x: 52, y: 214 }] },
  { d: "M52 296 H84 L128 252 H246 L302 308 H334", pads: [{ x: 52, y: 296 }, { x: 334, y: 308 }] },
  { d: "M676 0 L606 70", pads: [{ x: 606, y: 70 }] },
  { d: "M706 0 L682 24", pads: [{ x: 682, y: 24 }] },
  // Lower field: two traces from the left edge sweeping under the IC toward the NFC zone.
  { d: "M0 352 H92 L144 300 H214 L298 384 H470 L506 420", pads: [{ x: 506, y: 420 }] },
  { d: "M0 394 H100 L152 342 H200 L284 426 H452 L520 494 H604", pads: [{ x: 604, y: 494 }] },
  { d: "M0 372 H22", pads: [{ x: 22, y: 372 }] },
  // Bottom edge trace with a 45° rise and fall.
  { d: "M268 540 L344 464 H424 L500 540", pads: [] },
];

/** Five 45° hatch bars, bottom-left: the signature stripe motif. */
export function hatchBars(): string[] {
  const bars: string[] = [];
  const top = 438;
  const bottom = 486;
  const slant = bottom - top;
  for (let i = 0; i < 6; i++) {
    const x = 120 + i * 30;
    bars.push(`M${x + slant} ${top} H${x + slant + 16} L${x + 16} ${bottom} H${x} Z`);
  }
  return bars;
}

/** Board-space anchor points used by overlays and callouts. */
export const ANCHORS = {
  keyHole: { x: KEY_HOLE.cx + 20, y: KEY_HOLE.cy + 20 },
  logo: { x: 196, y: 120 },
  ic: { x: 448, y: 344 },
  led: PARTS.led,
  nfc: { x: NFC_ZONE.cx, y: NFC_ZONE.cy },
  nfcEdge: { x: NFC_ZONE.cx - NFC_ZONE.half, y: NFC_ZONE.cy + 60 },
  enig: { x: 214, y: 384 },
} as const satisfies Record<string, Point>;
