import { Section } from "@/components/ui/section";
import { SpecPlate } from "@/components/ui/spec-plate";
import { SECTION_IDS } from "@/lib/navigation";
import { publicConfig } from "@/lib/public-config";

/**
 * Slice 2A placeholders for anchors used by the navigation. Slice 2B replaces each one with the
 * full section. They state status honestly and contain no prices or availability claims.
 */

const HARDWARE_TARGETS = [
  { key: "Đế mạch", value: "FR4 đen mờ · độ dày đang thử nghiệm" },
  { key: "Bề mặt", value: "Hoa văn đồng mạ vàng ENIG" },
  { key: "Kết nối", value: "NFC 13,56 MHz" },
  { key: "Dự phòng", value: "Mã QR in mặt sau, cùng đường dẫn với NFC" },
  { key: "LED", value: "Ý tưởng thu năng lượng từ trường NFC, chưa kiểm chứng" },
] as const;

const MODES = [
  { key: "Link nhanh", value: "Mở thẳng portfolio, mạng xã hội hoặc trang dự án." },
  { key: "Danh thiếp số", value: "Tên, vai trò, tối đa năm liên kết và nút lưu danh bạ." },
  { key: "VietQR", value: "Tùy chọn nhận chuyển khoản, tắt cho tới khi được kiểm tra." },
  { key: "Báo mất", value: "Tạm ẩn nội dung, chỉ hiện lời nhắn và nút gọi cho chủ thẻ." },
] as const;

export function HardwareStub() {
  return (
    <Section id={SECTION_IDS.hardware} index="01" label="Phần cứng" title="Phần cứng đang ở giai đoạn mẫu thử.">
      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <p className="max-w-xl text-[17px] lg:col-span-5">
          Thông số bên cạnh là mục tiêu thiết kế. Kích thước, độ bền, khoảng cách đọc và độ sáng LED chỉ được công bố sau
          khi đo trên mẫu thật.
        </p>
        <SpecPlate caption="Mục tiêu thiết kế · chưa đo kiểm" rows={HARDWARE_TARGETS} className="lg:col-span-6 lg:col-start-7" />
      </div>
    </Section>
  );
}

export function PlaygroundStub() {
  return (
    <Section id={SECTION_IDS.playground} index="02" label="Tính năng" title="Một đường dẫn, bốn cách dùng.">
      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <p className="max-w-xl text-[17px] lg:col-span-5">
          Chọn cách chiếc móc khóa phản hồi khi được chạm và đổi lại bất cứ lúc nào. Bản xem thử tương tác cho từng chế độ
          đang được hoàn thiện.
        </p>
        <SpecPlate caption="Chế độ dự kiến" rows={MODES} className="lg:col-span-6 lg:col-start-7" />
      </div>
    </Section>
  );
}

export function PricingStub() {
  const channelUrl = publicConfig.contact.zalo ?? publicConfig.contact.messenger;
  const channelName = publicConfig.contact.zalo ? "Zalo" : "Messenger";
  return (
    <Section id={SECTION_IDS.pricing} index="03" label="Bảng giá" title="Chưa mở bán.">
      <p className="mt-8 max-w-xl text-[17px]">
        Giá và cách đặt hàng sẽ được công bố khi mẫu đạt kiểm tra phần cứng, có quy cách đóng gói và chính sách bảo hành.
      </p>
      {channelUrl ? (
        <p className="mt-6">
          <a
            href={channelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-accent-gold underline-offset-4 hover:underline"
          >
            Nhận tin khi có mẫu qua {channelName}
          </a>
        </p>
      ) : null}
    </Section>
  );
}
