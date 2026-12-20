import { type Locale, translator } from "@/lib/i18n";
import { ANCHORS, ART, apply, PRESENTATION, type Point } from "./geometry";

type Callout = {
  anchor: Point;
  /** Label row in art units: above the card for "top", below it for "bottom". */
  row: "top" | "bottom";
  /** Horizontal shift of the label column from the anchor, in art units (45° jog). */
  jog: number;
  /** "end" puts the label left of the leader, for callouts near the right edge. */
  align?: "start" | "end";
  code: string;
  text: string;
  codeEn?: string;
  textEn?: string;
};

const ROW_Y = { top: 48, bottom: 742 } as const;

const CALLOUTS: readonly Callout[] = [
  { anchor: ANCHORS.logo, row: "top", jog: -40, code: "01 · Logo", text: "Tap. Connect. Share." },
  { anchor: ANCHORS.led, row: "top", jog: 30, align: "end", code: "02 · LED amber", text: "Sáng khi đủ năng lượng RF", codeEn: "02 · Amber LED", textEn: "Lights up from RF energy" },
  { anchor: ANCHORS.enig, row: "bottom", jog: -60, code: "03 · PCB Art", text: "Đồng lộ mạ vàng ENIG", textEn: "Exposed ENIG gold copper" },
  { anchor: ANCHORS.ic, row: "bottom", jog: -20, code: "04 · IC NFC", text: "13,56 MHz", codeEn: "04 · NFC IC", textEn: "13.56 MHz" },
  { anchor: { x: ANCHORS.nfc.x + 60, y: ANCHORS.nfc.y + 150 }, row: "bottom", jog: 100, align: "end", code: "05 · Vùng chạm", text: "Chạm máy tại đây", codeEn: "05 · Touch zone", textEn: "Tap your phone here" },
];

/** Vertical leader from the anchor, then a 45° jog into the label column. */
function leaderPath(a: Point, rowY: number, jog: number): string {
  const sy = Math.sign(rowY - a.y);
  const jogY = rowY - sy * (Math.abs(jog) + 18);
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} V${jogY.toFixed(1)} L${(a.x + jog).toFixed(1)} ${(jogY + sy * Math.abs(jog)).toFixed(1)} V${rowY}`;
}

/** Engineering callouts from md up. Text stays HTML so it remains crisp and unrotated. */
export function PcbCardAnnotations({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const items = CALLOUTS.map((c) => ({ ...c, a: apply(PRESENTATION, c.anchor) }));
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden md:block" data-testid="pcb-annotations">
      <svg viewBox={`0 0 ${ART.w} ${ART.h}`} className="absolute inset-0 h-full w-full overflow-visible" fill="none">
        {items.map((c) => (
          <g key={c.code}>
            <path
              d={leaderPath(c.a, ROW_Y[c.row], c.jog)}
              stroke="var(--text-secondary)"
              strokeOpacity={0.5}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <circle cx={c.a.x} cy={c.a.y} r={4.5} fill="var(--bg-primary)" stroke="var(--accent-gold)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
      {items.map((c) => (
        <span
          key={c.code}
          data-callout
          className={`absolute block w-max leading-tight whitespace-nowrap ${c.align === "end" ? "text-right" : ""}`}
          style={{
            left: `${((c.a.x + c.jog) / ART.w) * 100}%`,
            top: `${(ROW_Y[c.row] / ART.h) * 100}%`,
            transform: c.align === "end" ? "translate(calc(-100% - 8px), -50%)" : "translate(8px, -50%)",
          }}
        >
          <span className="mono-label block text-[10.5px] text-accent-gold">{t(c.code, c.codeEn ?? c.code)}</span>
          <span className="mono-label block text-[10.5px] tracking-[0.06em] text-text-secondary normal-case">{t(c.text, c.textEn ?? c.text)}</span>
        </span>
      ))}
    </div>
  );
}
