/**
 * SMD part drawings in board units (0.1 mm). Visual approximations of common packages, not footprints.
 * All colours reference gradients defined in pcb-card-art.tsx.
 */

/** `k` scales the drawing about its centre; the card art shows parts slightly enlarged for legibility. */
type PartProps = { x: number; y: number; rotate?: number; k?: number };

const SILK = "#ECEAE3";

/** 0603 two-terminal chip: ENIG pads, tin fillets, tin end caps and a body. */
function Chip0603({ x, y, rotate = 0, k = 1, body, marking }: PartProps & { body: string; marking?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${k})`}>
      <rect x={-11} y={-5.5} width={7} height={11} rx={1} fill="url(#vlc-enig)" />
      <rect x={4} y={-5.5} width={7} height={11} rx={1} fill="url(#vlc-enig)" />
      <rect x={-10.5} y={-4.6} width={5} height={9.2} rx={2.2} fill="url(#vlc-tin)" />
      <rect x={5.5} y={-4.6} width={5} height={9.2} rx={2.2} fill="url(#vlc-tin)" />
      <rect x={-7.2} y={-4} width={14.4} height={8} rx={0.8} fill={body} />
      <rect x={-8} y={-4} width={2.8} height={8} rx={0.6} fill="url(#vlc-tin)" />
      <rect x={5.2} y={-4} width={2.8} height={8} rx={0.6} fill="url(#vlc-tin)" />
      <rect x={-5.2} y={-4} width={10.4} height={2.2} fill="#ffffff" opacity={0.08} />
      {marking ? (
        <text x={0} y={1.7} textAnchor="middle" fontSize={4.6} fill="#d8d8d8" className="font-mono">
          {marking}
        </text>
      ) : null}
    </g>
  );
}

export function Capacitor(props: PartProps) {
  return <Chip0603 {...props} body="url(#vlc-ceramic)" />;
}

export function Resistor(props: PartProps & { marking: string }) {
  return <Chip0603 {...props} body="#151517" />;
}

/** 0603 amber LED with water-clear lens and visible die. The lit state is an HTML overlay. */
export function Led({ x, y, k = 1 }: PartProps) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <rect x={-11} y={-5.5} width={7} height={11} rx={1} fill="url(#vlc-enig)" />
      <rect x={4} y={-5.5} width={7} height={11} rx={1} fill="url(#vlc-enig)" />
      <rect x={-10.5} y={-4.6} width={5} height={9.2} rx={2.2} fill="url(#vlc-tin)" />
      <rect x={5.5} y={-4.6} width={5} height={9.2} rx={2.2} fill="url(#vlc-tin)" />
      <rect x={-7.6} y={-4.4} width={15.2} height={8.8} rx={1} fill="#e7e2d6" />
      <rect x={-6.4} y={-3.4} width={12.8} height={6.8} rx={1.4} fill="url(#vlc-led-lens)" />
      <rect x={-1.6} y={-1.6} width={3.2} height={3.2} fill="#f6c76a" />
      <rect x={-6.4} y={-3.4} width={12.8} height={1.6} rx={0.8} fill="#ffffff" opacity={0.35} />
      <rect x={5.6} y={-4.4} width={1.4} height={8.8} fill="#4f8a55" opacity={0.85} />
    </g>
  );
}

/** QFN-style NFC IC with tin side terminals and laser marking. No real part number is implied. */
export function NfcIc({ x, y, k = 1 }: PartProps) {
  const pins = [-12, -6, 0, 6, 12];
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <rect x={-24} y={-24} width={48} height={48} rx={2} fill="url(#vlc-enig)" opacity={0.9} />
      {pins.map((p) => (
        <g key={p} fill="url(#vlc-tin)">
          <rect x={p - 1.8} y={-23.5} width={3.6} height={5} rx={0.8} />
          <rect x={p - 1.8} y={18.5} width={3.6} height={5} rx={0.8} />
          <rect x={-23.5} y={p - 1.8} width={5} height={3.6} rx={0.8} />
          <rect x={18.5} y={p - 1.8} width={5} height={3.6} rx={0.8} />
        </g>
      ))}
      <rect x={-20} y={-20} width={40} height={40} rx={1.6} fill="url(#vlc-ic)" />
      <rect x={-20} y={-20} width={40} height={40} rx={1.6} fill="none" stroke="#2b2d32" strokeWidth={0.8} />
      <circle cx={-13.5} cy={-13.5} r={2.2} fill="#0b0c0d" stroke="#2c2e33" strokeWidth={0.6} />
      <text x={0} y={1} textAnchor="middle" fontSize={7.4} fill="#80848c" letterSpacing={0.6} className="font-mono">
        VL01
      </text>
      <text x={0} y={10} textAnchor="middle" fontSize={5.4} fill="#6a6e75" letterSpacing={0.5} className="font-mono">
        2611 K
      </text>
      {/* Silkscreen courtyard corners and pin-1 marker. */}
      <g stroke={SILK} strokeWidth={1.3} fill="none" opacity={0.86}>
        <path d="M-29 -21 V-29 H-21 M21 -29 H29 V-21 M29 21 V29 H21 M-21 29 H-29 V21" />
      </g>
      <circle cx={-33} cy={-33} r={1.8} fill={SILK} opacity={0.86} />
    </g>
  );
}

/** Plated via: open (ENIG ring) or tented (covered by solder mask). */
export function Via({ x, y, open = false, r = 5 }: { x: number; y: number; open?: boolean; r?: number }) {
  if (open) {
    return (
      <g>
        <circle cx={x} cy={y} r={r + 1.2} fill="#08090a" />
        <circle cx={x} cy={y} r={r} fill="url(#vlc-enig)" />
        <circle cx={x} cy={y} r={r * 0.42} fill="#050506" />
      </g>
    );
  }
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#1a1c20" />
      <circle cx={x} cy={y} r={r * 0.45} fill="#111214" />
      <circle cx={x - r * 0.25} cy={y - r * 0.3} r={r * 0.5} fill="#ffffff" opacity={0.04} />
    </g>
  );
}

/** Fiducial: bare ENIG dot inside a solder-mask clearance ring. */
export function Fiducial({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={11} fill="#17181b" />
      <circle cx={x} cy={y} r={5} fill="url(#vlc-enig)" />
    </g>
  );
}

export const SILKSCREEN = SILK;
