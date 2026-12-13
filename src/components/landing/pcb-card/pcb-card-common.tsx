import { BOARD, boardOutlinePath } from "./geometry";

/** White silkscreen ink. */
export const SILKSCREEN = "#ECEAE3";

/**
 * Shared gradients, clips and filters for the card illustrations. Each SVG passes its own prefix
 * so front and back can render on the same page without duplicate element IDs.
 */
export function CardDefs({ prefix: p }: { prefix: string }) {
  return (
    <defs>
      {/* ENIG: warm gold with a diagonal specular band from a top-left key light. */}
      <linearGradient id={`${p}-enig`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={BOARD.w} y2={BOARD.h}>
        <stop offset="0" stopColor="#8a6a1e" />
        <stop offset="0.14" stopColor="#c19a3c" />
        <stop offset="0.27" stopColor="#ecd384" />
        <stop offset="0.33" stopColor="#f8e8ad" />
        <stop offset="0.42" stopColor="#d4ae4c" />
        <stop offset="0.64" stopColor="#a8822a" />
        <stop offset="0.84" stopColor="#d0a945" />
        <stop offset="1" stopColor="#7a5a16" />
      </linearGradient>
      {/* Logo in object space so the small mark gets its own highlight. */}
      <linearGradient id={`${p}-enig-logo`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f3dc93" />
        <stop offset="0.45" stopColor="#d2ac4a" />
        <stop offset="1" stopColor="#9b7726" />
      </linearGradient>
      <linearGradient id={`${p}-mask`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={BOARD.w} y2={BOARD.h}>
        <stop offset="0" stopColor="#18191c" />
        <stop offset="0.55" stopColor="#111214" />
        <stop offset="1" stopColor="#0b0c0d" />
      </linearGradient>
      <linearGradient id={`${p}-sheen`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={BOARD.w} y2={BOARD.h}>
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.07" />
        <stop offset="0.3" stopColor="#ffffff" stopOpacity="0.02" />
        <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="0.85" stopColor="#ffffff" stopOpacity="0.02" />
        <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`${p}-rim`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={BOARD.w} y2={BOARD.h}>
        <stop offset="0" stopColor="#f2dfa8" stopOpacity="0.4" />
        <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.08" />
        <stop offset="1" stopColor="#ffffff" stopOpacity="0.04" />
      </linearGradient>
      <linearGradient id={`${p}-tin`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#eef0f2" />
        <stop offset="0.45" stopColor="#a9aeb5" />
        <stop offset="1" stopColor="#6c7178" />
      </linearGradient>
      <linearGradient id={`${p}-ceramic`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#a8936b" />
        <stop offset="1" stopColor="#6f5f43" />
      </linearGradient>
      <linearGradient id={`${p}-ic`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#25272b" />
        <stop offset="0.5" stopColor="#17181b" />
        <stop offset="1" stopColor="#111214" />
      </linearGradient>
      <radialGradient id={`${p}-led-lens`} cx="0.5" cy="0.5" r="0.6">
        <stop offset="0" stopColor="#f6c46e" />
        <stop offset="1" stopColor="#c47a2c" />
      </radialGradient>
      <radialGradient id={`${p}-floor`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#000000" stopOpacity="0.75" />
        <stop offset="1" stopColor="#000000" stopOpacity="0" />
      </radialGradient>

      <clipPath id={`${p}-board-clip`}>
        <path d={boardOutlinePath()} />
      </clipPath>

      <filter id={`${p}-blur-soft`} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="20" />
      </filter>
      <filter id={`${p}-blur-contact`} x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="4" />
      </filter>
      {/* Static matte texture: sparse light specks over the solder mask. */}
      <filter id={`${p}-grain`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" stitchTiles="stitch" />
        <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.1 -0.52" />
      </filter>
    </defs>
  );
}

/** Unplated (NPTH) drill: the far wall shows bare fibreglass, darker toward the bottom. */
export function HoleWall({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#4a3f29" />
      <circle cx={cx} cy={cy + r * 0.28} r={r * 0.92} fill="#060607" />
    </g>
  );
}

/** Contactless glyph: a dot and three arcs opening to the right, centred on the origin. */
export function NfcGlyph({ size, color = SILKSCREEN }: { size: number; color?: string }) {
  const s = size / 60;
  return (
    <g transform={`scale(${s})`} fill="none" stroke={color} strokeWidth={4.6} strokeLinecap="round">
      <path d="M-14 -7 a10 10 0 0 1 0 14" />
      <path d="M-3 -15 a20 20 0 0 1 0 30" />
      <path d="M8 -23 a31 31 0 0 1 0 46" />
      <path d="M19 -30 a41 41 0 0 1 0 60" />
    </g>
  );
}
