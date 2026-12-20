import { type Locale, translator } from "@/lib/i18n";

export function SkipLink({ locale }: { locale: Locale }) {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-gold-fill focus:px-4 focus:py-3 focus:font-semibold focus:text-on-gold"
    >
      {translator(locale)("Bỏ qua tới nội dung chính", "Skip to main content")}
    </a>
  );
}
