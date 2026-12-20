import { Copy } from "lucide-react";
import { useT } from "@/components/i18n/locale-provider";
import { decorativeQrCells } from "../../pcb-card/decorative-qr";
import { BrowserBar } from "../phone-frame";

type VietQrScreenProps = {
  cardHost: string;
  cardPath: string;
  recipient: string;
  bankName: string;
  bankCode: string;
  accountHolder: string;
  accountMasked: string;
};

const MODULES = 25;
const CELLS = decorativeQrCells({ modules: MODULES, seed: 0x51a7, plate: { start: 8, end: 17 } });

/**
 * Optional receiving section of a Bio page. The QR is decorative: no EMVCo payload, no checksum and
 * a centre plate reading “Mô phỏng”, so it cannot be scanned into a payment.
 */
export function VietQrScreen({ cardHost, cardPath, recipient, bankName, bankCode, accountHolder, accountMasked }: VietQrScreenProps) {
  const t = useT();
  return (
    <div className="flex h-full flex-col">
      <BrowserBar host={cardHost} path={cardPath} />
      <div className="flex min-h-0 flex-1 flex-col px-5 pt-3">
        <p className="mono-label text-center text-[9.5px] text-text-secondary">{t("Chuyển khoản cho", "Transfer to")}</p>
        <p className="mt-1 truncate text-center text-[16px] font-bold text-text-primary">{recipient}</p>

        <div className="mx-auto mt-3.5 w-[66%] rounded-[14px] bg-[#f4f2ec] p-2.5 shadow-[0_14px_30px_-16px_rgba(0,0,0,0.9)]">
          <DecorativeQr plate={t(["MÔ", "PHỎNG"], ["DEMO", "ONLY"])} />
          <p className="mt-1.5 flex items-center justify-between px-0.5 font-mono text-[8.5px] font-semibold tracking-[0.06em] text-[#3b3d42]">
            <span>VIETQR</span>
            <span>{bankCode}</span>
          </p>
        </div>

        <dl className="mt-4 border-t border-white/[0.06] text-[12px]">
          <Row label={t("Ngân hàng", "Bank")} value={bankName} />
          <Row label={t("Chủ tài khoản", "Account holder")} value={accountHolder} />
          <div className="flex h-[40px] items-center justify-between gap-3 border-b border-white/[0.06]">
            <dt className="text-text-secondary">{t("Số tài khoản", "Account number")}</dt>
            <dd className="flex items-center gap-2 font-mono text-[12px] text-text-primary">
              {accountMasked}
              <Copy aria-hidden="true" className="size-3.5 text-accent-gold" />
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-[10.5px] leading-snug text-text-secondary">
          {t("Kiểm tra đúng tên người nhận trong ứng dụng ngân hàng trước khi chuyển.", "Check the recipient's name in your banking app before you transfer.")}
        </p>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex h-[40px] items-center justify-between gap-3 border-b border-white/[0.06]">
      <dt className="text-text-secondary">{label}</dt>
      <dd className="truncate font-semibold text-text-primary">{value}</dd>
    </div>
  );
}

function DecorativeQr({ plate }: { plate: string[] }) {
  const m = 4;
  const size = MODULES * m;
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={m * 7} height={m * 7} fill="#0b0c0e" />
      <rect x={x + m} y={y + m} width={m * 5} height={m * 5} fill="#f4f2ec" />
      <rect x={x + m * 2} y={y + m * 2} width={m * 3} height={m * 3} fill="#0b0c0e" />
    </g>
  );
  return (
    <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="block h-auto w-full" shapeRendering="crispEdges">
      {CELLS.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x * m} y={c.y * m} width={m} height={m} fill="#0b0c0e" />
      ))}
      {finder(0, 0)}
      {finder((MODULES - 7) * m, 0)}
      {finder(0, (MODULES - 7) * m)}
      <rect x={8 * m + 1} y={8 * m + 1} width={9 * m - 2} height={9 * m - 2} rx={3} fill="#0b0c0e" />
      <text
        x={size / 2}
        y={size / 2 - 1.5}
        textAnchor="middle"
        fill="#d4af37"
        fontFamily="var(--font-jetbrains-mono), monospace"
        fontSize="5.4"
        fontWeight="700"
        letterSpacing="0.4"
      >
        {plate[0]}
      </text>
      <text
        x={size / 2}
        y={size / 2 + 5.5}
        textAnchor="middle"
        fill="#d4af37"
        fontFamily="var(--font-jetbrains-mono), monospace"
        fontSize="5.4"
        fontWeight="700"
        letterSpacing="0.4"
      >
        {plate[1]}
      </text>
    </svg>
  );
}
