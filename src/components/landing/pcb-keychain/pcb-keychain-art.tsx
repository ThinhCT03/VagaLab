import {
  ANTENNA,
  ART,
  BOARD,
  EDGE_DEPTH,
  HOLE,
  PRESENTATION,
  antennaPath,
  antennaTerminals,
  apply,
  boardOutlinePath,
  circlePath,
  screenOffsetInBoard,
  toSvgMatrix,
  type Point,
} from "./geometry";
import { Capacitor, Fiducial, Led, NfcIc, Resistor, SILKSCREEN, Via } from "./pcb-parts";

const MATRIX = toSvgMatrix(PRESENTATION);
const OUTLINE = boardOutlinePath();
const OUTLINE_WITH_HOLE = `${OUTLINE} ${circlePath(HOLE.cx, HOLE.cy, HOLE.drill)}`;
const ANTENNA_D = antennaPath();
const TERMINALS = antennaTerminals();

/** Thickness layers from the bottom solder mask up to the top mask lip, offset straight down on screen. */
const EDGE_LAYERS = [
  { dy: EDGE_DEPTH, fill: "#040405" },
  { dy: EDGE_DEPTH - 2.5, fill: "#0b0b0c" },
  { dy: EDGE_DEPTH - 5, fill: "#3a352a" },
  { dy: EDGE_DEPTH - 8, fill: "#2b2720" },
  { dy: EDGE_DEPTH - 11, fill: "#141415" },
] as const;

/** Masked copper (under black solder mask) drawn as slightly raised dark lines. */
const MASKED_TRACES = [
  "M160 357 V312",
  "M136 372 H128",
  "M184 372 H192",
  "M122 387 V433",
  "M168 403 V414 L183 429 V434",
  "M137 440 H148 L156 448 H176 L182 442",
  "M201 440 H210 V454",
  "M108 470 V463 L116 455",
  "M152 403 V418 L142 428",
  "M150 128 V140 H139",
  "M176 128 V140 H190",
];

/**
 * Split keyring seen in perspective: a tilted ellipse of flat steel wire, two coils, threaded
 * through the plated hole. The whole ring is drawn behind the board; a short front arc is drawn
 * again on top where the wire passes over the board edge into the hole.
 */
const RING_TILT = (-32 * Math.PI) / 180;
const RING_RX = 92;
const RING_RY = 50;
const RING_T_HOLE = 1.05;
const RING_FRONT_SWEEP = 0.8;
const RING_COILS = [0, 4.6];

function keyringGeometry() {
  const hole = apply(PRESENTATION, { x: HOLE.cx, y: HOLE.cy });
  const local = { x: RING_RX * Math.cos(RING_T_HOLE), y: RING_RY * Math.sin(RING_T_HOLE) };
  const cos = Math.cos(RING_TILT);
  const sin = Math.sin(RING_TILT);
  const center = { x: hole.x - (local.x * cos - local.y * sin), y: hole.y - (local.x * sin + local.y * cos) };
  return { center };
}

const RING = keyringGeometry();
const BARREL_SHIFT = screenOffsetInBoard(0, EDGE_DEPTH);

function ringPoint(rx: number, ry: number, t: number): Point {
  const lx = rx * Math.cos(t);
  const ly = ry * Math.sin(t);
  return {
    x: RING.center.x + lx * Math.cos(RING_TILT) - ly * Math.sin(RING_TILT),
    y: RING.center.y + lx * Math.sin(RING_TILT) + ly * Math.cos(RING_TILT),
  };
}

function ringPath(offset: number, front: boolean): string {
  const rx = RING_RX + offset;
  const ry = RING_RY + offset * 0.6;
  const deg = ((RING_TILT * 180) / Math.PI).toFixed(2);
  const fmt = (p: Point) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  if (front) {
    const from = ringPoint(rx, ry, RING_T_HOLE);
    const to = ringPoint(rx, ry, RING_T_HOLE - RING_FRONT_SWEEP);
    return `M${fmt(from)} A${rx} ${ry} ${deg} 0 0 ${fmt(to)}`;
  }
  const a = ringPoint(rx, ry, 0);
  const b = ringPoint(rx, ry, Math.PI);
  return `M${fmt(a)} A${rx} ${ry} ${deg} 1 1 ${fmt(b)} A${rx} ${ry} ${deg} 1 1 ${fmt(a)}`;
}

function RingStrands({ front = false }: { front?: boolean }) {
  return (
    <g fill="none" strokeLinecap="round">
      {RING_COILS.map((offset) => {
        const d = ringPath(offset, front);
        return (
          <g key={offset}>
            <path d={d} stroke="#15171a" strokeWidth={6.4} />
            <path d={d} stroke="url(#vlk-steel)" strokeWidth={4.6} />
            <path d={d} stroke="#ffffff" strokeOpacity={0.6} strokeWidth={1} transform="translate(-0.7 -1.1)" />
          </g>
        );
      })}
    </g>
  );
}

function Defs() {
  return (
    <defs>
      {/* ENIG: warm gold with a diagonal specular band from a top-left key light. */}
      <linearGradient id="vlk-enig" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={BOARD.w} y2={BOARD.h}>
        <stop offset="0" stopColor="#7c5c18" />
        <stop offset="0.16" stopColor="#b38c2e" />
        <stop offset="0.3" stopColor="#e6c96d" />
        <stop offset="0.37" stopColor="#f7e6a6" />
        <stop offset="0.45" stopColor="#d1ab48" />
        <stop offset="0.68" stopColor="#a17d26" />
        <stop offset="0.86" stopColor="#c59f3f" />
        <stop offset="1" stopColor="#6e5113" />
      </linearGradient>
      <linearGradient id="vlk-enig-wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3b2c0b" />
        <stop offset="1" stopColor="#a8842d" />
      </linearGradient>
      <linearGradient id="vlk-mask" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={BOARD.w} y2={BOARD.h}>
        <stop offset="0" stopColor="#17181b" />
        <stop offset="0.55" stopColor="#101113" />
        <stop offset="1" stopColor="#0b0c0d" />
      </linearGradient>
      <linearGradient id="vlk-sheen" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={BOARD.w} y2={BOARD.h}>
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.075" />
        <stop offset="0.3" stopColor="#ffffff" stopOpacity="0.02" />
        <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="0.82" stopColor="#ffffff" stopOpacity="0.025" />
        <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="vlk-rim" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={BOARD.w} y2={BOARD.h}>
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
        <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.07" />
        <stop offset="1" stopColor="#ffffff" stopOpacity="0.03" />
      </linearGradient>
      <linearGradient id="vlk-tin" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#eef0f2" />
        <stop offset="0.45" stopColor="#a9aeb5" />
        <stop offset="1" stopColor="#6c7178" />
      </linearGradient>
      <linearGradient id="vlk-ceramic" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#a8936b" />
        <stop offset="1" stopColor="#6f5f43" />
      </linearGradient>
      <linearGradient id="vlk-ic" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#25272b" />
        <stop offset="0.5" stopColor="#17181b" />
        <stop offset="1" stopColor="#111214" />
      </linearGradient>
      <radialGradient id="vlk-led-lens" cx="0.5" cy="0.5" r="0.6">
        <stop offset="0" stopColor="#f0a35a" />
        <stop offset="1" stopColor="#b25a2a" />
      </radialGradient>
      <linearGradient id="vlk-steel" gradientUnits="userSpaceOnUse" x1="120" y1="20" x2="300" y2="200">
        <stop offset="0" stopColor="#e4e7eb" />
        <stop offset="0.3" stopColor="#8a9098" />
        <stop offset="0.55" stopColor="#c9cdd3" />
        <stop offset="0.8" stopColor="#6b7078" />
        <stop offset="1" stopColor="#a3a8af" />
      </linearGradient>
      <radialGradient id="vlk-floor" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#000000" stopOpacity="0.75" />
        <stop offset="1" stopColor="#000000" stopOpacity="0" />
      </radialGradient>

      <clipPath id="vlk-board-clip">
        <path d={OUTLINE} />
      </clipPath>
      <clipPath id="vlk-drill-clip">
        <circle cx={HOLE.cx} cy={HOLE.cy} r={HOLE.drill} />
      </clipPath>

      <filter id="vlk-blur-soft" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="18" />
      </filter>
      <filter id="vlk-blur-contact" x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="3.5" />
      </filter>
      {/* Static matte texture: sparse light specks over the solder mask. */}
      <filter id="vlk-grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" stitchTiles="stitch" />
        <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.1 -0.52" />
      </filter>
    </defs>
  );
}

function Silkscreen() {
  return (
    <g fill={SILKSCREEN} opacity={0.88}>
      <text x={112} y={58} fontSize={25} fontWeight={700} letterSpacing={2.6} className="font-sans">
        VAGALAB
      </text>
      <text x={113} y={83} fontSize={11.5} letterSpacing={1} className="font-mono">
        VL-K1
      </text>
      <text x={168} y={83} fontSize={11.5} letterSpacing={1} className="font-mono">
        REV 1.0
      </text>
      <text x={113} y={103} fontSize={9.5} letterSpacing={0.8} className="font-mono" opacity={0.85}>
        13.56MHz · NFC
      </text>
      <text x={150} y={118} fontSize={7} textAnchor="middle" className="font-mono" opacity={0.8}>
        TP1
      </text>
      <text x={176} y={118} fontSize={7} textAnchor="middle" className="font-mono" opacity={0.8}>
        TP2
      </text>
      <text x={130} y={350} fontSize={8} className="font-mono">
        U1
      </text>
      <text x={101} y={383} fontSize={8} className="font-mono">
        C1
      </text>
      <text x={204} y={383} fontSize={8} className="font-mono">
        C2
      </text>
      <text x={124} y={458} fontSize={8} className="font-mono">
        R1
      </text>
      <text x={186} y={458} fontSize={8} className="font-mono">
        D1
      </text>
      {/* LED polarity: triangle and bar. */}
      <path d="M204 452 l6 3.5 -6 3.5 Z M211 452 v7" stroke={SILKSCREEN} strokeWidth={1} fill="none" />
      <text x={14} y={342} fontSize={9} letterSpacing={1.2} className="font-mono" transform="rotate(-90 14 342)" textAnchor="middle">
        ANT1
      </text>
      <text x={BOARD.w / 2} y={552} fontSize={8} letterSpacing={2} textAnchor="middle" className="font-mono" opacity={0.75}>
        VAGALAB.VN
      </text>
      {/* Component outlines. */}
      <g stroke={SILKSCREEN} strokeWidth={1.1} fill="none">
        <rect x={112} y={366} width={20} height={28} rx={1.5} />
        <rect x={188} y={366} width={20} height={28} rx={1.5} />
        <rect x={115} y={432} width={30} height={16} rx={1.5} />
        <rect x={175} y={432} width={30} height={16} rx={1.5} />
      </g>
    </g>
  );
}

/** Gold brand artwork inside the coil: the symbol's V of two 45° traces meeting in a plated via. */
function BrandArtwork() {
  const legs = "M124 236 V258 L153 287 M196 236 V258 L167 287";
  return (
    <g>
      <path d={legs} stroke="#060607" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d={legs} stroke="url(#vlk-enig)" strokeWidth={10.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d={legs} stroke="#fff6d6" strokeOpacity={0.28} strokeWidth={1.4} fill="none" transform="translate(-1.1 -1.3)" />
      {[124, 196].map((x) => (
        <g key={x}>
          <circle cx={x} cy={234} r={9.5} fill="#060607" />
          <circle cx={x} cy={234} r={8.2} fill="url(#vlk-enig)" />
        </g>
      ))}
      <circle cx={160} cy={298} r={15} fill="#060607" />
      <circle cx={160} cy={298} r={13.4} fill="url(#vlk-enig)" />
      <circle cx={160} cy={298} r={5.2} fill="#050506" />
      <path d="M150.5 290.5 a13.4 13.4 0 0 1 12 -5.5" stroke="#fff6d6" strokeOpacity={0.45} strokeWidth={1.4} fill="none" />
    </g>
  );
}

function Antenna() {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={ANTENNA_D} stroke="#060607" strokeWidth={ANTENNA.width + 2.4} />
      <path d={ANTENNA_D} stroke="url(#vlk-enig)" strokeWidth={ANTENNA.width} />
      <path d={ANTENNA_D} stroke="#fff6d6" strokeOpacity={0.22} strokeWidth={1.3} transform="translate(-1.2 -1.4)" />
      <path d={ANTENNA_D} stroke="#000000" strokeOpacity={0.25} strokeWidth={1.1} transform="translate(1.3 1.6)" />
    </g>
  );
}

/**
 * VL-K1 keychain illustration. Static server-rendered SVG; interactive overlays live in the client layer.
 * Concept artwork only: routing and parts are illustrative, not a validated electrical design.
 */
export function PcbKeychainArt() {
  return (
    <svg
      viewBox={`0 0 ${ART.w} ${ART.h}`}
      className="block h-full w-full overflow-visible"
      role="img"
      aria-labelledby="vlk-art-title"
    >
      <title id="vlk-art-title">
        Mô phỏng móc khóa VL-K1: bo mạch đen mờ với anten NFC và hoa văn đồng mạ vàng ENIG, linh kiện dán, đèn LED màu hổ phách và vòng móc khóa.
      </title>
      <Defs />

      {/* Floor and cast shadows. */}
      <ellipse cx={ART.centerX + 24} cy={ART.centerY + 300} rx={200} ry={34} fill="url(#vlk-floor)" />
      <g transform="translate(30 44)" opacity={0.75}>
        <path d={OUTLINE} transform={MATRIX} fill="#000000" filter="url(#vlk-blur-soft)" />
      </g>
      <g transform="translate(4 18)" opacity={0.8}>
        <path d={OUTLINE} transform={MATRIX} fill="#000000" filter="url(#vlk-blur-contact)" />
      </g>

      {/* Keyring strands behind the board (visible outside it and through the hole). */}
      <RingStrands />

      {/* Board thickness. */}
      {EDGE_LAYERS.map((layer) => (
        <g key={layer.dy} transform={`translate(0 ${layer.dy})`}>
          <path d={OUTLINE_WITH_HOLE} transform={MATRIX} fill={layer.fill} fillRule="evenodd" />
        </g>
      ))}

      {/* Top face. */}
      <g transform={MATRIX}>
        <path d={OUTLINE_WITH_HOLE} fill="url(#vlk-mask)" fillRule="evenodd" />

        {/* Plated barrel: the far wall of the hole seen at an angle. */}
        <g clipPath="url(#vlk-drill-clip)">
          <path
            d={`${circlePath(HOLE.cx, HOLE.cy, HOLE.drill)} ${circlePath(HOLE.cx + BARREL_SHIFT.x, HOLE.cy + BARREL_SHIFT.y, HOLE.drill)}`}
            fill="url(#vlk-enig-wall)"
            fillRule="evenodd"
          />
        </g>
        <path d={`${circlePath(HOLE.cx, HOLE.cy, HOLE.ring + 1.5)} ${circlePath(HOLE.cx, HOLE.cy, HOLE.drill)}`} fill="#060607" fillRule="evenodd" />
        <path d={`${circlePath(HOLE.cx, HOLE.cy, HOLE.ring)} ${circlePath(HOLE.cx, HOLE.cy, HOLE.drill)}`} fill="url(#vlk-enig)" fillRule="evenodd" />
        <circle cx={HOLE.cx} cy={HOLE.cy} r={HOLE.ring - 2.5} fill="none" stroke="#fff6d6" strokeOpacity={0.18} strokeWidth={1} />

        {/* Copper under solder mask. */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {MASKED_TRACES.map((d) => (
            <g key={d}>
              <path d={d} stroke="#1a1c20" strokeWidth={7} />
              <path d={d} stroke="#22252a" strokeWidth={3} transform="translate(-0.5 -0.6)" />
            </g>
          ))}
        </g>

        <Antenna />
        <BrandArtwork />

        <Fiducial x={292} y={122} />
        <Fiducial x={24} y={124} />
        {[150, 176].map((x) => (
          <g key={x}>
            <circle cx={x} cy={128} r={7.6} fill="#060607" />
            <circle cx={x} cy={128} r={6.6} fill="url(#vlk-enig)" />
          </g>
        ))}

        <Via x={TERMINALS.outer.x} y={TERMINALS.outer.y} open r={6.5} />
        <Via x={TERMINALS.inner.x} y={TERMINALS.inner.y} open r={5.5} />
        <Via x={116} y={455} />
        <Via x={210} y={456} />
        <Via x={142} y={428} />
        <Via x={139} y={140} r={4} />
        <Via x={190} y={140} r={4} />
        <Via x={250} y={110} r={4} />
        <Via x={262} y={128} r={4} />

        <NfcIc x={160} y={380} />
        <Capacitor x={122} y={380} rotate={90} />
        <Capacitor x={198} y={380} rotate={90} />
        <Resistor x={130} y={440} marking="103" />
        <Led x={190} y={440} />

        <Silkscreen />

        {/* Matte finish: soft key-light sheen and static grain, clipped to the board. */}
        <g clipPath="url(#vlk-board-clip)">
          <rect x={0} y={0} width={BOARD.w} height={BOARD.h} fill="url(#vlk-sheen)" />
          <rect x={0} y={0} width={BOARD.w} height={BOARD.h} filter="url(#vlk-grain)" opacity={0.22} />
        </g>
        <path d={OUTLINE} fill="none" stroke="url(#vlk-rim)" strokeWidth={1.6} />
      </g>

      {/* Keyring strands passing over the board edge into the hole. */}
      <g opacity={0.45} transform="translate(2.5 5)" filter="url(#vlk-blur-contact)">
        <RingStrands front />
      </g>
      <RingStrands front />
    </svg>
  );
}
