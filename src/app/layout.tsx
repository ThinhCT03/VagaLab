import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { THEME_COLOR, THEME_SCRIPT } from "@/lib/theme";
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
  themeColor: THEME_COLOR.dark,
  // Lets env(safe-area-inset-*) reach the sticky bar and mobile menu on notched phones.
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // English pages get lang="en" after the export (scripts/localize-export.mjs), and data-theme is
    // set before first paint, so both attributes may differ from what React rendered.
    <html lang="vi" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
