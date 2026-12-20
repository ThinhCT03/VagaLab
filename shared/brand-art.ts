/**
 * Brand artwork used by both the site (React) and the Worker's public card pages (HTML strings):
 * the VagaLab symbol and the banner of a Bio page. Constants only, never user input, so the markup
 * may be inserted without escaping.
 */

/**
 * VagaLab symbol from the Signature Series concept (slide 2): two notched wings forming a V above a
 * diamond. Geometry in a 100 × 80 box with a 0.6 slant, shared by the UI, the favicon and the
 * card artwork so the mark stays identical everywhere.
 */
export const LOGO_VIEWBOX = { w: 100, h: 80 } as const;

const LEFT_WING: readonly (readonly [number, number])[] = [
  [0, 0],
  [23, 0],
  [45.2, 37],
  [33.8, 56],
  [18.8, 31],
  [33, 31],
  [29.1, 24.5],
  [14.7, 24.5],
];

const toPath = (points: readonly (readonly [number, number])[]) => `M${points.map(([x, y]) => `${x} ${y}`).join(" L")} Z`;

export const LOGO_PATHS = [
  toPath(LEFT_WING),
  toPath(LEFT_WING.map(([x, y]) => [LOGO_VIEWBOX.w - x, y] as const)),
  toPath([
    [50, 44],
    [62, 62],
    [50, 80],
    [38, 62],
  ]),
] as const;

const GOLD = "#D4AF37";

/** Antenna turns around the touch zone, then traces routed at 0° and 45° that end in via pads. */
const RINGS = [104, 88, 72, 56].map(
  (half, i) =>
    `<rect x="${392 - half}" y="${72 - half}" width="${half * 2}" height="${half * 2}" rx="${half * 0.3}" stroke-opacity="${(0.75 - i * 0.1).toFixed(2)}"/>`,
);
const TRACES = [
  "M0 118H74L96 96H196L214 78H278",
  "M0 130H92L114 108H206L224 90H262",
  "M150 0V22L170 42H232",
  "M172 0V12L190 30H252",
  "M120 152V138L132 126H236",
].map((d) => `<path d="${d}"/>`);
const PADS = [
  [278, 78],
  [262, 90],
  [232, 42],
  [252, 30],
  [236, 126],
].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#101114"/>`);

export const BANNER_VIEWBOX = "0 0 480 152";

/** A crop of the Signature card: matte black board, ENIG traces and the NFC zone. */
export const BANNER_ART = [
  `<path fill="#101114" d="M0 0H480V152H0Z"/>`,
  `<g fill="none" stroke="${GOLD}" stroke-width="1.5">${RINGS.join("")}<g stroke-opacity=".6">${TRACES.join("")}</g>${PADS.join("")}</g>`,
  // NFC waves in the centre of the zone.
  `<g fill="none" stroke="#ECEAE3" stroke-width="3.5" stroke-linecap="round"><path d="M380 62a16 16 0 0 1 0 20"/><path d="M389 55a27 27 0 0 1 0 34"/><path d="M398 48a38 38 0 0 1 0 48"/></g>`,
].join("");

/** The symbol in the banner's top left corner, drawn over BANNER_ART. */
export const BANNER_LOGO = `<g fill="${GOLD}" transform="translate(22 20) scale(.34)">${LOGO_PATHS.map((d) => `<path d="${d}"/>`).join("")}</g>`;
