import { LOGO_PATHS } from "@/components/layout/brand-mark";
import {
  ART,
  BOARD,
  EDGE_DEPTH,
  KEY_HOLE,
  MOUNT_DRILL,
  MOUNT_HOLES,
  MOUNT_KEEPOUT,
  NFC_ZONE,
  PARTS,
  PRESENTATION,
  ROUTES,
  boardOutlinePath,
  boardWithHolesPath,
  circlePath,
  hatchBars,
  nfcPanel,
  nfcRings,
  roundedRectPath,
  toSvgMatrix,
} from "./geometry";
import { CardDefs, HoleWall, NfcGlyph, SILKSCREEN } from "./pcb-card-common";
import { Capacitor, Led, NfcIc, Resistor, Via } from "./pcb-parts";

const MATRIX = toSvgMatrix(PRESENTATION);
const OUTLINE = boardOutlinePath();
const BODY = boardWithHolesPath(false);
const HATCH = hatchBars();
const RINGS = nfcRings();
const PANEL = nfcPanel();

/** Thickness layers from the bottom solder mask up to the top mask lip, offset straight down on screen. */
const EDGE_LAYERS = [
  { dy: EDGE_DEPTH, fill: "#040405" },
  { dy: EDGE_DEPTH - 2, fill: "#0a0a0b" },
  { dy: EDGE_DEPTH - 4, fill: "#6b5a37" },
  { dy: EDGE_DEPTH - 7, fill: "#8b7650" },
  { dy: EDGE_DEPTH - 9.5, fill: "#16161a" },
] as const;

/** Copper under solder mask: short local connections, drawn as faintly raised dark lines. */
const MASKED_TRACES = [
  "M393 306 H404 L410 312 H418",
  "M393 340 H404 L410 334 H418",
  "M480 314 H528",
  "M480 330 H496 L512 346 H528",
  "M448 290 V282",
  "M634 116 V138",
  "M670 116 V138",
  "M740 110 V138",
];

function Exposed({ d, width = 5.5 }: { d: string; width?: number }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke="#060607" strokeWidth={width + 3} />
      <path d={d} stroke="url(#vlc-enig)" strokeWidth={width} />
      <path d={d} stroke="#fff6d6" strokeOpacity={0.25} strokeWidth={1.1} transform="translate(-0.8 -1)" />
    </g>
  );
}

function Pad({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={10.5} fill="#060607" />
      <circle cx={x} cy={y} r={9} fill="url(#vlc-enig)" />
      <circle cx={x} cy={y} r={3.6} fill="#050506" />
    </g>
  );
}

function Holes() {
  return (
    <g>
      <HoleWall cx={KEY_HOLE.cx} cy={KEY_HOLE.cy} r={KEY_HOLE.drill} />
      <path d={`${circlePath(KEY_HOLE.cx, KEY_HOLE.cy, KEY_HOLE.keepout)} ${circlePath(KEY_HOLE.cx, KEY_HOLE.cy, KEY_HOLE.drill + 1)}`} fill="#060607" fillRule="evenodd" />
      <path d={`${circlePath(KEY_HOLE.cx, KEY_HOLE.cy, KEY_HOLE.keepout - 2)} ${circlePath(KEY_HOLE.cx, KEY_HOLE.cy, KEY_HOLE.drill + 3)}`} fill="url(#vlc-enig)" fillRule="evenodd" />
      {MOUNT_HOLES.map((h) => (
        <g key={`${h.x}-${h.y}`}>
          <HoleWall cx={h.x} cy={h.y} r={MOUNT_DRILL} />
          <path d={`${circlePath(h.x, h.y, MOUNT_KEEPOUT)} ${circlePath(h.x, h.y, MOUNT_DRILL + 1)}`} fill="#060607" fillRule="evenodd" />
          <path d={`${circlePath(h.x, h.y, MOUNT_KEEPOUT - 2)} ${circlePath(h.x, h.y, MOUNT_DRILL + 2.5)}`} fill="url(#vlc-enig)" fillRule="evenodd" />
        </g>
      ))}
    </g>
  );
}

function NfcZone() {
  return (
    <g>
      {RINGS.map((r) => (
        <Exposed key={r.size} d={roundedRectPath(r.x, r.y, r.size, r.size, r.radius)} width={NFC_ZONE.width} />
      ))}
      <path d={roundedRectPath(PANEL.x, PANEL.y, PANEL.size, PANEL.size, PANEL.radius)} fill="#0d0e10" stroke="#25272c" strokeWidth={1.5} />
      <g transform={`translate(${NFC_ZONE.cx + 4} ${NFC_ZONE.cy - 36})`}>
        <NfcGlyph size={58} />
      </g>
      <text x={NFC_ZONE.cx} y={NFC_ZONE.cy + 42} textAnchor="middle" fontSize={40} fontWeight={700} fill={SILKSCREEN} className="font-sans">
        NFC
      </text>
      <text x={NFC_ZONE.cx} y={NFC_ZONE.cy + 72} textAnchor="middle" fontSize={16} fontWeight={600} letterSpacing={2} fill={SILKSCREEN} className="font-sans">
        TAP HERE
      </text>
    </g>
  );
}

function Branding() {
  const s = 0.8;
  return (
    <g>
      <g transform={`translate(156 62) scale(${s})`}>
        {LOGO_PATHS.map((d) => (
          <path key={d} d={d} fill="url(#vlc-enig-logo)" stroke="#060607" strokeWidth={1.5 / s} paintOrder="stroke" />
        ))}
      </g>
      <text x={254} y={113} fontSize={60} fontWeight={700} letterSpacing={-0.6} fill={SILKSCREEN} className="font-sans">
        VagaLab
      </text>
      <text x={257} y={152} fontSize={15} fontWeight={600} letterSpacing={1.4} fill={SILKSCREEN} opacity={0.92} className="font-sans">
        TAP. CONNECT. SHARE.
      </text>
    </g>
  );
}

function RevisionMark() {
  return (
    <text x={712} y={524} fontSize={12} letterSpacing={1.6} fill={SILKSCREEN} opacity={0.6} className="font-mono">
      REV 1.0
    </text>
  );
}

type PcbCardArtProps = {
  /**
   * "none" leaves the logo and wordmark area empty for an overlay that draws a customer's brand
   * in the same coordinates (see b2b/brand-preview). Everything else stays VagaLab's design.
   */
  branding?: "vagalab" | "none";
  /** Accessible description; defaults to the VagaLab card. */
  title?: string;
};

/** Default accessible descriptions, by language. */
export const CARD_TITLE = {
  vi: "Mô phỏng thẻ VagaLab Signature NFC Card: bo mạch đen mờ 85,6 × 54 mm với đường đồng mạ vàng ENIG, vùng chạm NFC, IC, đèn LED amber và logo VagaLab.",
  en: "Simulated VagaLab Signature NFC Card: a matte black 85.6 × 54 mm circuit board with ENIG gold-plated copper traces, an NFC touch zone, an IC, an amber LED and the VagaLab logo.",
} as const;

/**
 * VagaLab Signature NFC Card, front. Static server-rendered SVG; interactive overlays live in the
 * client layer. Concept artwork after the Rev 1.0 slides: routing and parts are illustrative only.
 */
export function PcbCardArt({ branding = "vagalab", title = CARD_TITLE.vi }: PcbCardArtProps = {}) {
  return (
    <svg viewBox={`0 0 ${ART.w} ${ART.h}`} className="block h-full w-full overflow-visible" role="img" aria-labelledby="vlc-art-title">
      <title id="vlc-art-title">{title}</title>
      <CardDefs prefix="vlc" />

      {/* Floor and cast shadows. */}
      <ellipse cx={ART.centerX + 30} cy={ART.centerY + 250} rx={430} ry={40} fill="url(#vlc-floor)" />
      <g transform="translate(26 40)" opacity={0.7}>
        <path d={OUTLINE} transform={MATRIX} fill="#000000" filter="url(#vlc-blur-soft)" />
      </g>
      <g transform="translate(3 16)" opacity={0.85}>
        <path d={OUTLINE} transform={MATRIX} fill="#000000" filter="url(#vlc-blur-contact)" />
      </g>

      {/* Board thickness: black mask, natural FR4 core, black mask lip. */}
      {EDGE_LAYERS.map((layer) => (
        <g key={layer.dy} transform={`translate(0 ${layer.dy})`}>
          <path d={BODY} transform={MATRIX} fill={layer.fill} fillRule="evenodd" />
        </g>
      ))}

      {/* Top face. */}
      <g transform={MATRIX}>
        <path d={BODY} fill="url(#vlc-mask)" fillRule="evenodd" />

        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {MASKED_TRACES.map((d) => (
            <g key={d}>
              <path d={d} stroke="#1a1c20" strokeWidth={7} />
              <path d={d} stroke="#22252a" strokeWidth={3} transform="translate(-0.5 -0.6)" />
            </g>
          ))}
        </g>

        {ROUTES.map((r) => (
          <Exposed key={r.d} d={r.d} />
        ))}
        {ROUTES.flatMap((r) => r.pads).map((p) => (
          <Pad key={`${p.x}-${p.y}`} x={p.x} y={p.y} />
        ))}
        <g>
          {HATCH.map((d) => (
            <g key={d}>
              <path d={d} fill="#060607" stroke="#060607" strokeWidth={3} strokeLinejoin="round" />
              <path d={d} fill="url(#vlc-enig)" />
            </g>
          ))}
        </g>

        <Holes />
        <NfcZone />
        {branding === "vagalab" ? <Branding /> : null}
        <RevisionMark />

        <Via x={448} y={280} />
        <Via x={634} y={140} />
        <Via x={670} y={140} />
        <Via x={740} y={140} />

        <NfcIc x={PARTS.ic.x} y={PARTS.ic.y} k={1.25} />
        <Capacitor x={PARTS.c1.x} y={PARTS.c1.y} k={1.5} />
        <Capacitor x={PARTS.c2.x} y={PARTS.c2.y} k={1.5} />
        <Resistor x={PARTS.r1.x} y={PARTS.r1.y} rotate={90} k={1.6} marking="" />
        <Resistor x={PARTS.r2.x} y={PARTS.r2.y} rotate={90} k={1.6} marking="" />
        <Led x={PARTS.led.x} y={PARTS.led.y} k={2} />

        {/* Matte finish: soft key-light sheen and static grain, clipped to the board. */}
        <g clipPath="url(#vlc-board-clip)">
          <rect x={0} y={0} width={BOARD.w} height={BOARD.h} fill="url(#vlc-sheen)" />
          <rect x={0} y={0} width={BOARD.w} height={BOARD.h} filter="url(#vlc-grain)" opacity={0.2} />
        </g>
        <path d={OUTLINE} fill="none" stroke="url(#vlc-rim)" strokeWidth={2} />
      </g>
    </svg>
  );
}
