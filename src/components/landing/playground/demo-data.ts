/**
 * Fictional content for the storefront playground. Everything here is invented for the demo:
 * names, domains (reserved .example TLD), bank and phone numbers. It lives only in the browser
 * bundle and must never be imported by worker/ or used as a production fixture.
 */

export type FeatureId = "profile" | "redirect" | "vietqr" | "lost";

export type FeatureInfo = {
  id: FeatureId;
  index: string;
  label: string;
  /** Short label for the compact mobile selector. */
  short: string;
  /** One-line purpose shown in the desktop selector. */
  hint: string;
  title: string;
  description: string;
};

export const FEATURES: readonly FeatureInfo[] = [
  {
    id: "profile",
    index: "01",
    label: "Danh thiếp số",
    short: "Danh thiếp",
    hint: "Hồ sơ, liên kết và lưu danh bạ",
    title: "Một trang hồ sơ gọn gàng thay cho danh thiếp giấy.",
    description:
      "Người nhận chạm thẻ là thấy tên, chức danh, các liên kết quan trọng và nút lưu danh bạ dạng vCard. Thử đổi tên và chức danh của bạn bên dưới.",
  },
  {
    id: "redirect",
    index: "02",
    label: "Chuyển hướng",
    short: "Chuyển hướng",
    hint: "Đổi đích đến, thẻ giữ nguyên",
    title: "Đổi đích đến bất cứ lúc nào, chip giữ nguyên.",
    description:
      "Thẻ luôn mở cùng một đường dẫn cố định. Bạn chọn nơi đường dẫn đó chuyển tới trong trang quản lý: portfolio hôm nay, website ngày mai.",
  },
  {
    id: "vietqr",
    index: "03",
    label: "Chuyển khoản",
    short: "Chuyển khoản",
    hint: "Thông tin nhận tiền và VietQR",
    title: "Nhận chuyển khoản mà không cần đọc số tài khoản.",
    description:
      "Tùy chọn hiển thị ngân hàng, chủ tài khoản và mã VietQR trên hồ sơ. Người chuyển vẫn kiểm tra lại tên người nhận trong ứng dụng ngân hàng.",
  },
  {
    id: "lost",
    index: "04",
    label: "Báo mất",
    short: "Báo mất",
    hint: "Màn hình giúp người nhặt liên hệ",
    title: "Lỡ đánh rơi, thẻ chỉ còn hiện lời nhắn hoàn trả.",
    description:
      "Bật chế độ báo mất trong trang quản lý: hồ sơ được ẩn tạm thời, người nhặt chỉ thấy lời nhắn và nút gọi cho bạn. Tắt đi là hồ sơ cũ quay lại.",
  },
];

export type DemoProfile = { displayName: string; role: string };

export const DEMO_PROFILE: DemoProfile = { displayName: "Trần Minh An", role: "Kỹ sư phần cứng nhúng" };

export const DEMO_BIO = "Thiết kế bo mạch và thiết bị IoT nhỏ gọn tại TP.HCM. Sẵn sàng cộng tác cho dự án phần cứng mở.";

export type DemoLink = { label: string; hint: string; kind: "portfolio" | "linkedin" | "github" | "zalo" };

export const DEMO_LINKS: readonly DemoLink[] = [
  { label: "Portfolio", hint: "Dự án phần cứng 2026", kind: "portfolio" },
  { label: "LinkedIn", hint: "Kinh nghiệm và kết nối", kind: "linkedin" },
  { label: "GitHub", hint: "Firmware và thư viện mở", kind: "github" },
  { label: "Zalo", hint: "Nhắn tin trực tiếp", kind: "zalo" },
];

export type DestinationId = "portfolio" | "website" | "social";

export type Destination = { id: DestinationId; label: string; host: string; path: string; hint: string };

export const DESTINATIONS: readonly Destination[] = [
  { id: "portfolio", label: "Portfolio", host: "minhan.example", path: "/du-an", hint: "Dự án gần đây" },
  { id: "website", label: "Website studio", host: "studio-minhan.example", path: "/", hint: "Dịch vụ và liên hệ" },
  { id: "social", label: "Trang mạng xã hội", host: "social.example", path: "/@minhan.hw", hint: "Bài đăng mới nhất" },
];

export const DEMO_BANK = {
  bankName: "Ngân hàng Mẫu",
  bankCode: "MẪU",
  accountHolder: "TRAN MINH AN",
  accountMasked: "0123 •••• 6789",
} as const;

export const DEMO_LOST = {
  note: "Mình vừa làm rơi thẻ này. Bạn gọi giúp mình theo số bên dưới để hẹn chỗ nhận lại nhé.",
  phoneMasked: "+84 9•• ••• 123",
} as const;

const FEATURE_BY_ID = Object.fromEntries(FEATURES.map((f) => [f.id, f])) as Record<FeatureId, FeatureInfo>;
const DESTINATION_BY_ID = Object.fromEntries(DESTINATIONS.map((d) => [d.id, d])) as Record<DestinationId, Destination>;

export function featureById(id: FeatureId): FeatureInfo {
  return FEATURE_BY_ID[id];
}

export function destinationById(id: DestinationId): Destination {
  return DESTINATION_BY_ID[id];
}
