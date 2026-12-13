import { Section } from "@/components/ui/section";
import { SECTION_IDS } from "@/lib/navigation";
import { Playground } from "./playground";

/** “Tính năng”: the four planned Basic-tier experiences, demonstrated on a simulated phone. */
export function PlaygroundSection() {
  return (
    <Section
      id={SECTION_IDS.playground}
      index="02"
      label="Tính năng"
      title={
        <>
          Một tấm thẻ.
          <br />
          Nhiều cách kết nối.
        </>
      }
    >
      <div className="mt-5 grid gap-x-8 gap-y-3 lg:grid-cols-12">
        <p className="max-w-xl text-[17px] lg:col-span-6">
          Đổi nội dung trực tuyến bất cứ lúc nào, không cần ghi lại chip NFC. Bốn trải nghiệm dưới đây thuộc gói Basic dự
          kiến, chọn từng mục để xem người nhận sẽ thấy gì.
        </p>
      </div>
      <Playground />
    </Section>
  );
}
