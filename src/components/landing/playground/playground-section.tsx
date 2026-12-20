import { Section } from "@/components/ui/section";
import { type Locale, translator } from "@/lib/i18n";
import { SECTION_IDS } from "@/lib/navigation";
import { Playground } from "./playground";

/** “Tính năng”: the four planned Basic-tier experiences, demonstrated on a simulated phone. */
export function PlaygroundSection({ locale }: { locale: Locale }) {
  const t = translator(locale);
  return (
    <Section
      id={SECTION_IDS.playground}
      index="02"
      label={t("Tính năng", "Features")}
      title={
        <>
          {t("Một tấm thẻ.", "One card.")}
          <br />
          {t("Nhiều cách kết nối.", "Many ways to connect.")}
        </>
      }
    >
      <div className="mt-5 grid gap-x-8 gap-y-3 lg:grid-cols-12">
        <p className="max-w-xl text-[17px] lg:col-span-6">
          {t(
            "Đổi nội dung trực tuyến bất cứ lúc nào, không cần ghi lại chip NFC. Bốn trải nghiệm dưới đây thuộc gói Basic dự kiến, chọn từng mục để xem người nhận sẽ thấy gì.",
            "Change the content online at any time without rewriting the NFC chip. The four experiences below belong to the planned Basic plan; pick one to see what the other person sees.",
          )}
        </p>
      </div>
      <Playground />
    </Section>
  );
}
