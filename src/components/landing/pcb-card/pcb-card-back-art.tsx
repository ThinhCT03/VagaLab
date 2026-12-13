import { LOGO_PATHS } from "@/components/layout/brand-mark";
import {
  BOARD,
  KEY_HOLE,
  MOUNT_DRILL,
  MOUNT_HOLES,
  MOUNT_KEEPOUT,
  boardOutlinePath,
  boardWithHolesPath,
  circlePath,
  roundedRectPath,
} from "./geometry";
import { CardDefs, HoleWall, NfcGlyph, SILKSCREEN } from "./pcb-card-common";

const P = "vlb";
const BODY = boardWithHolesPath(true);
const KEY_X = BOARD.w - KEY_HOLE.cx;

/** Fictitious card ID in the docs/API.md format (six characters). */
export const DEMO_CARD_ID = "8X92AZ";

const BACK_TITLE = `Mặt sau thẻ VagaLab: logo VagaLab.vn, hướng dẫn chạm điện thoại hoặc quét mã QR, mã QR riêng của thẻ và Card ID ${DEMO_CARD_ID}. Mã QR trong hình chỉ là minh họa.`;

const QR = { x: 572, y: 176, size: 196, modules: 25 } as const;

/**
 * Deterministic decorative QR-like pattern: real finder and timing patterns, pseudo-random data.
 * It is deliberately not a valid code, so the illustration can never be scanned to a live URL.
 */
function qrModules(): { x: number; y: number }[] {
  const n = QR.modules;
  const cells: { x: number; y: number }[] = [];
  const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
  const inLogo = (x: number, y: number) => x >= 9 && x <= 15 && y >= 9 && y <= 15;
  let seed = 0x2f6b;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      if (inFinder(x, y) || inLogo(x, y)) continue;
      const timing = (x === 6 || y === 6) && (x + y) % 2 === 0;
      if (timing || (seed >> 16) % 100 < 47) cells.push({ x, y });
    }
  }
  return cells;
}

const QR_CELLS = qrModules();

function Finder({ x, y, m }: { x: number; y: number; m: number }) {
  return (
    <g>
      <rect x={x} y={y} width={m * 7} height={m * 7} fill="#0b0c0e" />
      <rect x={x + m} y={y + m} width={m * 5} height={m * 5} fill="#f4f2ec" />
      <rect x={x + m * 2} y={y + m * 2} width={m * 3} height={m * 3} fill="#0b0c0e" />
    </g>
  );
}

function QrBlock() {
  const pad = 12;
  const m = (QR.size - pad * 2) / QR.modules;
  const ox = QR.x + pad;
  const oy = QR.y + pad;
  const logoSize = m * 7;
  return (
    <g>
      <path d={roundedRectPath(QR.x, QR.y, QR.size, QR.size, 12)} fill="#f4f2ec" />
      {QR_CELLS.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={ox + c.x * m} y={oy + c.y * m} width={m + 0.3} height={m + 0.3} fill="#0b0c0e" />
      ))}
      <Finder x={ox} y={oy} m={m} />
      <Finder x={ox + (QR.modules - 7) * m} y={oy} m={m} />
      <Finder x={ox} y={oy + (QR.modules - 7) * m} m={m} />
      <rect x={ox + 9 * m} y={oy + 9 * m} width={logoSize} height={logoSize} rx={4} fill="#0b0c0e" />
      <g transform={`translate(${ox + 9 * m + logoSize * 0.14} ${oy + 9 * m + logoSize * 0.2}) scale(${(logoSize * 0.72) / 100})`}>
        {LOGO_PATHS.map((d) => (
          <path key={d} d={d} fill={`url(#${P}-enig-logo)`} />
        ))}
      </g>
    </g>
  );
}

function ScanIcon() {
  return (
    <g fill="none" stroke={SILKSCREEN} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M-15 -7 V-15 H-7 M7 -15 H15 V-7 M15 7 V15 H7 M-7 15 H-15 V7" />
      <path d="M-9 0 H9" />
    </g>
  );
}

function LinkIcon() {
  return (
    <g fill="none" stroke={SILKSCREEN} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 -15 H15 V-2 M15 -15 L-1 1" />
      <path d="M8 5 V15 H-15 V-8 H-5" />
    </g>
  );
}

function Instructions() {
  const rows = [
    { y: 238, icon: <NfcGlyph size={30} />, lines: ["Chạm điện thoại", "vào thẻ"] },
    { y: 318, icon: <ScanIcon />, lines: ["Hoặc quét mã QR"] },
    { y: 390, icon: <LinkIcon />, lines: ["Quản lý thẻ tại", "vagalab.vn/manage"] },
  ];
  return (
    <g>
      {rows.map((r) => (
        <g key={r.y}>
          <g transform={`translate(112 ${r.y})`}>{r.icon}</g>
          <text x={150} y={r.y + (r.lines.length > 1 ? -4 : 6)} fontSize={17} fill={SILKSCREEN} className="font-sans">
            {r.lines.map((line, i) => (
              <tspan key={line} x={150} dy={i === 0 ? 0 : 22}>
                {line}
              </tspan>
            ))}
          </text>
        </g>
      ))}
    </g>
  );
}

/**
 * VagaLab Signature NFC Card, rear. Flat, front-on view after the Rev 1.0 slide: instructions,
 * a per-card QR and the Card ID. The PIN is never printed on the PCB.
 */
export function PcbCardBackArt() {
  return (
    <svg viewBox="-40 -30 936 630" className="block h-full w-full" role="img" aria-labelledby="vlb-art-title">
      <title id="vlb-art-title">{BACK_TITLE}</title>
      <CardDefs prefix={P} />

      <ellipse cx={BOARD.w / 2} cy={BOARD.h + 26} rx={420} ry={26} fill={`url(#${P}-floor)`} />
      <path d={boardOutlinePath()} transform="translate(0 10)" fill="#000000" opacity={0.8} filter={`url(#${P}-blur-contact)`} />
      <path d={BODY} transform="translate(0 7)" fill="#6b5a37" fillRule="evenodd" />
      <path d={BODY} transform="translate(0 3.5)" fill="#16161a" fillRule="evenodd" />
      <path d={BODY} fill={`url(#${P}-mask)`} fillRule="evenodd" />

      {/* Holes: mirrored keyring hole top-right, four mounting holes. */}
      <HoleWall cx={KEY_X} cy={KEY_HOLE.cy} r={KEY_HOLE.drill} />
      <path d={`${circlePath(KEY_X, KEY_HOLE.cy, KEY_HOLE.keepout - 2)} ${circlePath(KEY_X, KEY_HOLE.cy, KEY_HOLE.drill + 3)}`} fill={`url(#${P}-enig)`} fillRule="evenodd" />
      {MOUNT_HOLES.map((h) => (
        <g key={`${h.x}-${h.y}`}>
          <HoleWall cx={h.x} cy={h.y} r={MOUNT_DRILL} />
          <path d={`${circlePath(h.x, h.y, MOUNT_KEEPOUT - 2)} ${circlePath(h.x, h.y, MOUNT_DRILL + 2.5)}`} fill={`url(#${P}-enig)`} fillRule="evenodd" />
        </g>
      ))}

      {/* Sparse ENIG accents, top and bottom. */}
      <g fill="none" stroke={`url(#${P}-enig)`} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
        <path d="M440 0 L470 30 H630 L662 62" />
        <path d="M250 540 L290 500 H446 L486 540" />
        <path d="M302 520 H434" strokeWidth={4} />
      </g>
      <circle cx={662} cy={62} r={9} fill={`url(#${P}-enig)`} />
      <circle cx={662} cy={62} r={3.6} fill="#050506" />

      {/* Branding. */}
      <g transform="translate(92 66) scale(0.66)">
        {LOGO_PATHS.map((d) => (
          <path key={d} d={d} fill={`url(#${P}-enig-logo)`} />
        ))}
      </g>
      <text x={168} y={114} fontSize={50} fontWeight={700} letterSpacing={-0.5} fill={SILKSCREEN} className="font-sans">
        VagaLab.vn
      </text>
      <text x={172} y={150} fontSize={15} fontWeight={600} letterSpacing={2} fill={SILKSCREEN} opacity={0.9} className="font-sans">
        SMART NFC CARD
      </text>

      <Instructions />
      <path d="M486 206 V420" stroke={`url(#${P}-enig)`} strokeWidth={3} />

      <QrBlock />
      <path d={roundedRectPath(QR.x, 398, QR.size, 40, 20)} fill="none" stroke={`url(#${P}-enig)`} strokeWidth={3} />
      <text x={QR.x + QR.size / 2} y={425} textAnchor="middle" fontSize={19} letterSpacing={1.5} fill={SILKSCREEN} className="font-mono">
        ID: {DEMO_CARD_ID}
      </text>

      <g clipPath={`url(#${P}-board-clip)`}>
        <rect x={0} y={0} width={BOARD.w} height={BOARD.h} fill={`url(#${P}-sheen)`} />
        <rect x={0} y={0} width={BOARD.w} height={BOARD.h} filter={`url(#${P}-grain)`} opacity={0.18} />
      </g>
      <path d={boardOutlinePath()} fill="none" stroke={`url(#${P}-rim)`} strokeWidth={2} />
    </svg>
  );
}
