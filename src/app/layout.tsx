import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// next/font downloads at build time and self-hosts the files in the static export.
const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const SITE_DESCRIPTION =
  "VagaLab Signature NFC Card: thẻ NFC làm từ bo mạch PCB đen mờ với đường đồng ENIG. Chạm hoặc quét QR để mở hồ sơ, đường dẫn hay thông tin chuyển khoản, đổi nội dung bất cứ lúc nào.";

// No canonical URL or preview image until the production domain and artwork are confirmed.
export const metadata: Metadata = {
  title: {
    default: "VagaLab · Signature NFC Card",
    template: "%s · VagaLab",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    title: "VagaLab · Signature NFC Card",
    description: SITE_DESCRIPTION,
    siteName: "VagaLab",
    locale: "vi_VN",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B0C0E",
  // Lets env(safe-area-inset-*) reach the sticky bar and mobile menu on notched phones.
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-accent-gold focus:px-4 focus:py-3 focus:font-semibold focus:text-bg-primary"
        >
          Bỏ qua tới nội dung chính
        </a>
        {children}
      </body>
    </html>
  );
}
