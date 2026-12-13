import { ANCHORS, ART, apply, PRESENTATION, type Point } from "./geometry";

type Callout = {
  anchor: Point;
  /** Label row y and column side, in art units. */
  y: number;
  side: "left" | "right";
  code: string;
  text: string;
};

const COLUMN = { left: 104, right: 528 } as const;

const CALLOUTS: readonly Callout[] = [
  { anchor: ANCHORS.hole, y: 236, side: "left", code: "H1", text: "Lỗ móc mạ vàng" },
  { anchor: { x: 140, y: 392 }, y: 468, side: "left", code: "U1", text: "IC NFC" },
  { anchor: { x: 196, y: 234 }, y: 150, side: "right", code: "ENIG", text: "Đồng lộ mạ vàng" },
  { anchor: ANCHORS.antennaEdge, y: 300, side: "right", code: "ANT1", text: "Anten 13,56 MHz" },
  { anchor: { x: 196, y: 446 }, y: 520, side: "right", code: "D1 · LED", text: "Chưa đo kiểm" },
];

/** Leader line with 45° geometry: diagonal from the anchor, then horizontal to the label column. */
function leaderPath(a: Point, labelY: number, side: Callout["side"]): string {
  const endX = COLUMN[side];
  const dx = endX - a.x;
  const dy = labelY - a.y;
  const sx = Math.sign(dx) || 1;
  const sy = Math.sign(dy) || 1;
  if (Math.abs(dy) <= Math.abs(dx)) {
    const elbow = { x: a.x + sx * Math.abs(dy), y: labelY };
    return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${elbow.x.toFixed(1)} ${elbow.y.toFixed(1)} H${endX}`;
  }
  const elbowY = labelY - sy * Math.abs(dx);
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} V${elbowY.toFixed(1)} L${endX} ${labelY}`;
}

/** Engineering callouts at md and xl+ (hidden 1024–1279 px where the column leaves no label room). Text stays HTML so it remains crisp and unrotated. */
export function PcbAnnotations() {
  const items = CALLOUTS.map((c) => ({ ...c, a: apply(PRESENTATION, c.anchor) }));
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden md:block lg:hidden xl:block" data-testid="pcb-annotations">
      <svg viewBox={`0 0 ${ART.w} ${ART.h}`} className="absolute inset-0 h-full w-full overflow-visible" fill="none">
        {items.map((c) => (
          <g key={c.code}>
            <path d={leaderPath(c.a, c.y, c.side)} stroke="var(--text-secondary)" strokeOpacity={0.55} strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <circle cx={c.a.x} cy={c.a.y} r={3.2} fill="var(--bg-primary)" stroke="var(--accent-gold)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
      {items.map((c) => (
        <span
          key={c.code}
          className="absolute block -translate-y-1/2 leading-tight whitespace-nowrap"
          style={
            c.side === "left"
              ? { right: `${100 - (COLUMN.left / ART.w) * 100}%`, top: `${(c.y / ART.h) * 100}%`, paddingRight: 8, textAlign: "right" }
              : { left: `${(COLUMN.right / ART.w) * 100}%`, top: `${(c.y / ART.h) * 100}%`, paddingLeft: 8 }
          }
        >
          <span className="mono-label block text-[10.5px] text-accent-gold">{c.code}</span>
          <span className="mono-label block text-[10.5px] tracking-[0.08em] text-text-secondary normal-case">{c.text}</span>
        </span>
      ))}
    </div>
  );
}
