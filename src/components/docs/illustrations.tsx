import type { ReactNode } from "react";
import { decorativeQrCells } from "@/components/landing/pcb-card/decorative-qr";
import type { DocIllustration } from "@/content/docs";

/*
 * Schematic illustrations for /docs, drawn in the card's language: matte black, gold hairlines,
 * silkscreen labels. They explain where and how, not exact antenna positions or distances.
 */

const C = {
  bg: "#0b0c0e",
  board: "#121316",
  edge: "#2a2c31",
  surface: "#16181c",
  gold: "#d4af37",
  goldDim: "rgba(212,175,55,0.45)",
  silk: "#e8e6df",
  muted: "#9ca3af",
  faint: "#3a3d44",
  red: "#ef4444",
  green: "#22c55e",
} as const;

function Frame({ label, children, viewBox = "0 0 320 220" }: { label: string; children: ReactNode; viewBox?: string }) {
  return (
    <svg viewBox={viewBox} role="img" aria-label={label} className="block h-auto w-full" fill="none">
      {children}
    </svg>
  );
}

function Mono({ x, y, children, anchor = "start", fill = C.muted, size = 9 }: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: "start" | "middle" | "end";
  fill?: string;
  size?: number;
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} letterSpacing={0.8} fill={fill} className="font-mono">
      {children}
    </text>
  );
}

function Sans({ x, y, children, anchor = "start", fill = C.silk, size = 11, weight = 600 }: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: "start" | "middle" | "end";
  fill?: string;
  size?: number;
  weight?: number;
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight={weight} fill={fill} className="font-sans">
      {children}
    </text>
  );
}

/** The Signature card seen from above, with its NFC rings on the right half. */
function MiniCard({ x, y, w = 168 }: { x: number; y: number; w?: number }) {
  const h = (w * 54) / 85.6;
  const k = w / 168;
  const cx = x + 118 * k;
  const cy = y + h / 2 + 4 * k;
  return (
    <g>
      <rect x={x} y={y + 3} width={w} height={h} rx={9 * k} fill="#050506" />
      <rect x={x} y={y} width={w} height={h} rx={9 * k} fill={C.board} stroke={C.edge} />
      <circle cx={x + 14 * k} cy={y + 14 * k} r={5 * k} fill={C.bg} stroke={C.gold} strokeWidth={1.2} />
      <text x={x + 26 * k} y={y + 19 * k} fontSize={11 * k} fontWeight={700} fill={C.silk} className="font-sans">
        VagaLab
      </text>
      {[34, 26, 18].map((half) => (
        <rect
          key={half}
          x={cx - half * k}
          y={cy - half * k}
          width={half * 2 * k}
          height={half * 2 * k}
          rx={8 * k}
          stroke={C.gold}
          strokeWidth={2 * k}
        />
      ))}
      <text x={cx} y={cy + 3 * k} textAnchor="middle" fontSize={7 * k} fontWeight={700} fill={C.silk} className="font-sans">
        TAP HERE
      </text>
      <path d={`M${x + 16 * k} ${y + h - 20 * k} h${40 * k} l${8 * k} -${8 * k} h${16 * k}`} stroke={C.goldDim} strokeWidth={1.5 * k} />
      <rect x={x + 30 * k} y={y + 46 * k} width={14 * k} height={10 * k} rx={1.5 * k} fill="#1d1f24" stroke={C.faint} />
      <circle cx={x + 62 * k} cy={y + 52 * k} r={3 * k} fill="#ff4d2d" />
    </g>
  );
}

/** A phone seen from the back: body, camera block and an optional highlighted NFC area. */
function PhoneBack({ x, y, w = 96, h = 192, camera = true, children }: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  camera?: boolean;
  children?: ReactNode;
}) {
  const cy = y + 34;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={18} fill={C.surface} stroke={C.faint} strokeWidth={1.5} />
      {camera ? (
        <>
          <rect x={x + 12} y={cy - 22} width={40} height={44} rx={11} fill="#1d1f24" stroke={C.faint} />
          <circle cx={x + 24} cy={cy - 9} r={6} fill={C.bg} stroke={C.faint} />
          <circle cx={x + 40} cy={cy + 9} r={6} fill={C.bg} stroke={C.faint} />
        </>
      ) : null}
      {children}
    </g>
  );
}

function Field({ x, y, up = true }: { x: number; y: number; up?: boolean }) {
  const s = up ? -1 : 1;
  return (
    <g stroke={C.gold} strokeLinecap="round">
      {[10, 18, 26].map((r, i) => (
        <path key={r} d={`M${x - r} ${y} Q${x} ${y + s * r * 0.9} ${x + r} ${y}`} strokeOpacity={0.9 - i * 0.25} strokeWidth={1.3} />
      ))}
    </g>
  );
}

function IphoneTap() {
  return (
    <Frame label="iPhone úp mặt lưng, phần đầu máy đưa lại gần vùng TAP HERE của thẻ.">
      <MiniCard x={24} y={112} />
      {/* Phone seen from the back, its top edge pointing down at the card. */}
      <PhoneBack x={110} y={-70} camera={false}>
        <rect x={118} y={86} width={80} height={28} rx={10} stroke={C.gold} strokeDasharray="4 4" />
        <path d="M128 104 H188" stroke={C.gold} strokeOpacity={0.5} strokeWidth={4} strokeLinecap="round" />
      </PhoneBack>
      <Field x={158} y={150} up={false} />
      <path d="M200 100 H246 L256 90 H300" stroke={C.goldDim} />
      <circle cx={200} cy={100} r={2.5} fill={C.gold} />
      <Mono x={300} y={84} anchor="end" fill={C.gold}>
        CẠNH TRÊN IPHONE
      </Mono>
      <Mono x={24} y={212}>
        GIỮ GẦN · KHÔNG CẦN ẤN MẠNH
      </Mono>
    </Frame>
  );
}

function AndroidTap() {
  return (
    <Frame label="Điện thoại Android nhìn từ mặt lưng: vùng NFC có thể ở phần trên hoặc phần giữa, khác nhau theo máy.">
      <PhoneBack x={34} y={14}>
        <rect x={42} y={70} width={80} height={36} rx={10} stroke={C.gold} strokeDasharray="4 4" />
        <rect x={42} y={116} width={80} height={36} rx={10} stroke={C.gold} strokeDasharray="4 4" strokeOpacity={0.55} />
        <Mono x={82} y={92} anchor="middle" fill={C.gold}>
          ?
        </Mono>
        <Mono x={82} y={138} anchor="middle" fill={C.gold}>
          ?
        </Mono>
      </PhoneBack>
      <path d="M130 106 H160 L170 96 H206" stroke={C.goldDim} />
      <circle cx={130} cy={106} r={2.5} fill={C.gold} />
      <Sans x={210} y={92} size={11}>
        Vị trí ăng-ten
      </Sans>
      <Sans x={210} y={107} size={11}>
        khác nhau theo máy
      </Sans>
      <MiniCard x={176} y={134} w={124} />
      <Mono x={34} y={218}>
        DI CHUYỂN CHẬM · GIỮ YÊN KHI THẤY THÔNG BÁO
      </Mono>
    </Frame>
  );
}

function QrScan() {
  const cells = decorativeQrCells({ modules: 21, seed: 0x3c19, plate: { start: 9, end: 12 } });
  const size = 84;
  const m = size / 21;
  const qx = 118;
  const qy = 58;
  return (
    <Frame label="Camera điện thoại quét mã QR ở mặt sau thẻ và hiện đường dẫn để mở.">
      <rect x={86} y={10} width={148} height={208} rx={22} fill={C.surface} stroke={C.faint} strokeWidth={1.5} />
      <rect x={96} y={26} width={128} height={176} rx={12} fill={C.bg} />
      <rect x={qx - 6} y={qy - 6} width={size + 12} height={size + 12} rx={4} fill="#f3f1ea" />
      {cells.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={qx + c.x * m} y={qy + c.y * m} width={m + 0.1} height={m + 0.1} fill="#0b0c0e" />
      ))}
      {[
        [0, 0],
        [14, 0],
        [0, 14],
      ].map(([fx, fy]) => (
        <g key={`${fx}-${fy}`} transform={`translate(${qx + fx! * m} ${qy + fy! * m})`}>
          <rect width={7 * m} height={7 * m} fill="#0b0c0e" />
          <rect x={m} y={m} width={5 * m} height={5 * m} fill="#f3f1ea" />
          <rect x={2 * m} y={2 * m} width={3 * m} height={3 * m} fill="#0b0c0e" />
        </g>
      ))}
      {[
        [qx - 14, qy - 14, 1, 1],
        [qx + size + 14, qy - 14, -1, 1],
        [qx - 14, qy + size + 14, 1, -1],
        [qx + size + 14, qy + size + 14, -1, -1],
      ].map(([x, y, dx, dy]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y! + dy! * 14} V${y} H${x! + dx! * 14}`} stroke={C.gold} strokeWidth={2} />
      ))}
      <rect x={104} y={166} width={112} height={26} rx={8} fill={C.surface} stroke={C.edge} />
      <Mono x={160} y={182} anchor="middle" fill={C.silk} size={8}>
        vagalab.vn/t/8X92AZ
      </Mono>
      <Mono x={242} y={40}>
        MẶT SAU THẺ
      </Mono>
      <Mono x={242} y={54}>
        MÃ QR RIÊNG
      </Mono>
      <Mono x={20} y={212}>
        CẦN INTERNET
      </Mono>
    </Frame>
  );
}

function Flow({ steps, label }: { steps: readonly string[]; label: string }) {
  // Four nodes on a 2 × 2 grid, joined by one routed trace with 45° corners.
  const pos = [
    [16, 30],
    [168, 30],
    [168, 132],
    [16, 132],
  ] as const;
  return (
    <Frame label={label}>
      <path d="M152 58 H168 M240 86 V132 M168 160 H152" stroke={C.gold} strokeWidth={1.5} />
      {steps.map((text, i) => {
        const [x, y] = pos[i] ?? [0, 0];
        const lines = text.split("\n");
        return (
          <g key={text}>
            <rect x={x} y={y} width={136} height={56} rx={6} fill={i === steps.length - 1 ? "rgba(212,175,55,0.08)" : C.surface} stroke={i === steps.length - 1 ? C.gold : C.edge} />
            <Mono x={x + 12} y={y + 18} fill={C.gold}>
              {String(i + 1).padStart(2, "0")}
            </Mono>
            {lines.map((line, j) => (
              <Sans key={line} x={x + 12} y={y + 34 + j * 13} size={11}>
                {line}
              </Sans>
            ))}
          </g>
        );
      })}
      {[
        [160, 58],
        [240, 109],
        [160, 160],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={3.5} fill={C.bg} stroke={C.gold} strokeWidth={1.3} />
      ))}
    </Frame>
  );
}

function Redirect() {
  return (
    <Frame label="Thẻ và mã QR luôn trỏ về một địa chỉ cố định; bạn đổi nơi đến từ A sang B mà không ghi lại chip.">
      <MiniCard x={12} y={40} w={110} />
      <Mono x={12} y={30} fill={C.gold}>
        CHIP KHÔNG ĐỔI
      </Mono>
      <path d="M122 75 H140" stroke={C.gold} strokeWidth={1.5} />
      <rect x={140} y={62} width={92} height={26} rx={13} fill={C.surface} stroke={C.gold} />
      <Mono x={186} y={79} anchor="middle" fill={C.silk} size={8}>
        /t/8X92AZ
      </Mono>
      <path d="M232 75 H244 L256 63 V44 H262" stroke={C.faint} strokeWidth={1.5} strokeDasharray="3 3" />
      <path d="M232 75 H244 L256 87 V118 H262" stroke={C.gold} strokeWidth={1.5} />
      <rect x={262} y={30} width={50} height={28} rx={4} fill={C.surface} stroke={C.faint} />
      <Sans x={287} y={48} anchor="middle" size={11} fill={C.muted}>
        A
      </Sans>
      <rect x={262} y={104} width={50} height={28} rx={4} fill="rgba(212,175,55,0.08)" stroke={C.gold} />
      <Sans x={287} y={122} anchor="middle" size={11}>
        B
      </Sans>
      <Mono x={12} y={168}>
        A · PORTFOLIO HÔM NAY
      </Mono>
      <Mono x={12} y={184} fill={C.gold}>
        B · DỰ ÁN MỚI NGÀY MAI
      </Mono>
      <Mono x={12} y={208}>
        ĐỔI TRỰC TUYẾN · LẦN CHẠM SAU MỞ B
      </Mono>
    </Frame>
  );
}

function PinInsert() {
  return (
    <Frame label="Phiếu kích hoạt minh họa: mã thẻ công khai và mã PIN được che, giữ riêng tư.">
      <rect x={40} y={22} width={240} height={168} rx={6} fill="#efede6" />
      <rect x={40} y={22} width={240} height={30} rx={6} fill="#e2dfd5" />
      <Mono x={56} y={41} fill="#3b3d42" size={9}>
        PHIẾU KÍCH HOẠT · MINH HỌA
      </Mono>
      <Mono x={56} y={78} fill="#5b5e65" size={8}>
        MÃ THẺ (CÔNG KHAI)
      </Mono>
      <text x={56} y={100} fontSize={20} fontWeight={600} letterSpacing={3} fill="#111214" className="font-mono">
        8X92AZ
      </text>
      <path d="M56 116 H264" stroke="#c9c5b8" strokeDasharray="3 3" />
      <Mono x={56} y={136} fill="#5b5e65" size={8}>
        MÃ PIN (GIỮ RIÊNG TƯ)
      </Mono>
      <text x={56} y={160} fontSize={20} letterSpacing={6} fill="#111214" className="font-mono">
        • • • • • •
      </text>
      <rect x={226} y={134} width={36} height={32} rx={5} fill="#111214" />
      <path d="M236 134 v-7 a8 8 0 0 1 16 0 v7" stroke="#111214" strokeWidth={3} />
      <circle cx={244} cy={150} r={3} fill={C.gold} />
      <Mono x={40} y={212}>
        PIN KHÔNG IN TRÊN THẺ HAY MÃ QR
      </Mono>
    </Frame>
  );
}

function LostScreen() {
  return (
    <Frame label="Trang báo mất trên điện thoại người nhặt: chỉ có lời nhắn và nút gọi, không có định vị.">
      <rect x={86} y={8} width={148} height={208} rx={22} fill={C.surface} stroke={C.faint} strokeWidth={1.5} />
      <rect x={96} y={22} width={128} height={182} rx={12} fill={C.bg} />
      <rect x={96} y={22} width={128} height={4} rx={2} fill={C.red} />
      <circle cx={160} cy={62} r={16} stroke={C.red} strokeWidth={1.5} />
      <path d="M160 53 V64 M160 69 V71" stroke={C.red} strokeWidth={2} strokeLinecap="round" />
      <Sans x={160} y={100} anchor="middle" size={10.5}>
        Thẻ này đang được
      </Sans>
      <Sans x={160} y={114} anchor="middle" size={10.5}>
        báo mất
      </Sans>
      <rect x={110} y={126} width={100} height={4} rx={2} fill={C.faint} />
      <rect x={118} y={136} width={84} height={4} rx={2} fill={C.faint} />
      <rect x={106} y={160} width={108} height={30} rx={8} fill="#c42b2b" />
      <Sans x={160} y={179} anchor="middle" size={10} fill="#ffffff">
        Gọi cho chủ thẻ
      </Sans>
      <Mono x={244} y={60}>
        KHÔNG GPS
      </Mono>
      <Mono x={244} y={76}>
        KHÔNG NỘI DUNG CŨ
      </Mono>
    </Frame>
  );
}

function Handover() {
  const steps = [
    { x: 16, title: "Xóa nội dung", sub: "XÁC NHẬN BẰNG PIN" },
    { x: 118, title: "Đặt PIN tạm", sub: "TRAO RIÊNG TƯ" },
    { x: 220, title: "Người nhận", sub: "ĐỔI PIN NGAY" },
  ] as const;
  return (
    <Frame label="Chuyển giao thẻ: xóa nội dung, đặt PIN tạm, người nhận đổi PIN ngay.">
      <path d="M100 96 H118 M202 96 H220" stroke={C.gold} strokeWidth={1.5} />
      {steps.map((s, i) => (
        <g key={s.title}>
          <rect x={s.x} y={56} width={84} height={80} rx={6} fill={i === 2 ? "rgba(212,175,55,0.08)" : C.surface} stroke={i === 2 ? C.gold : C.edge} />
          <Mono x={s.x + 10} y={74} fill={C.gold}>
            {String(i + 1).padStart(2, "0")}
          </Mono>
          <Sans x={s.x + 10} y={104} size={11}>
            {s.title}
          </Sans>
          <Mono x={s.x + 10} y={122} size={7}>
            {s.sub}
          </Mono>
        </g>
      ))}
      <circle cx={109} cy={96} r={3.5} fill={C.bg} stroke={C.gold} strokeWidth={1.3} />
      <circle cx={211} cy={96} r={3.5} fill={C.bg} stroke={C.gold} strokeWidth={1.3} />
      <Mono x={16} y={176}>
        XÓA NỘI DUNG ĐĂNG XUẤT MỌI PHIÊN
      </Mono>
    </Frame>
  );
}

const ACTIVATION = ["Chạm hoặc\nquét thẻ", "Mã thẻ\nvà PIN", "Chọn và\nxem trước", "Lưu để\nkích hoạt"] as const;

export function DocIllustrationView({ id }: { id: DocIllustration }) {
  switch (id) {
    case "iphone":
      return <IphoneTap />;
    case "android":
      return <AndroidTap />;
    case "qr":
      return <QrScan />;
    case "activation":
      return <Flow steps={ACTIVATION} label="Kích hoạt lần đầu: chạm thẻ, nhập mã thẻ và PIN, chọn và xem trước nội dung, lưu để kích hoạt." />;
    case "redirect":
      return <Redirect />;
    case "pin":
      return <PinInsert />;
    case "lost":
      return <LostScreen />;
    case "handover":
      return <Handover />;
  }
}
