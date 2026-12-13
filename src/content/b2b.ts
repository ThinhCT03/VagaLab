/**
 * /b2b copy. No minimum order, discount, lead time, delivery promise, customer, testimonial,
 * partner or certification is stated (docs/SPEC.md). Proposed customisation is labelled as such.
 */
import type { B2bUseCaseId } from "../lib/b2b-inquiry";

export type UseCase = { id: B2bUseCaseId; index: string; title: string; scenario: string; detail: string };

export const USE_CASES: readonly UseCase[] = [
  {
    id: "staff",
    index: "01",
    title: "Danh thiếp nhân viên",
    scenario: "Mỗi nhân viên một thẻ mang nhận diện công ty, chạm để mở hồ sơ hoặc trang liên hệ.",
    detail: "Khi nhân sự thay đổi, nội dung được xóa và thẻ có thể trao cho người mới cùng PIN mới.",
  },
  {
    id: "gifts",
    index: "02",
    title: "Quà tặng doanh nghiệp",
    scenario: "Một món quà là bo mạch thật, vẫn còn hữu ích sau ngày trao tặng.",
    detail: "Đường dẫn trên thẻ có thể đổi sang trang cảm ơn, catalogue hay thông tin mới mà không cần thu hồi thẻ.",
  },
  {
    id: "events",
    index: "03",
    title: "Hội nghị và sự kiện công nghệ",
    scenario: "Thẻ cho diễn giả và ban tổ chức: chạm để mở hồ sơ, slide hoặc lịch trình.",
    detail: "Sau sự kiện, chủ thẻ tự đổi nội dung cho chương trình tiếp theo.",
  },
  {
    id: "hackathon",
    index: "04",
    title: "Hackathon và cộng đồng sáng tạo",
    scenario: "Kỷ niệm mang tinh thần kỹ thuật cho người tham gia và đội ngũ cố vấn.",
    detail: "Mỗi thẻ có thể mở trang dự án, kết quả hoặc kênh cộng đồng của chính người giữ thẻ.",
  },
  {
    id: "partners",
    index: "05",
    title: "Bộ quà tặng đối tác",
    scenario: "Kết hợp thẻ, bộ mica bảo vệ và bao bì thành một bộ quà có chủ đích.",
    detail: "Mỗi thẻ có mã thẻ và mã QR riêng, nên từng đối tác nhận một trang đích riêng.",
  },
];

export type CustomStatus = "design" | "proposed" | "later";

export const CUSTOM_STATUS_LABEL: Record<CustomStatus, string> = {
  design: "Có trong thiết kế Gen 1",
  proposed: "Đề xuất · cần mẫu thử và duyệt kỹ thuật",
  later: "Dịch vụ phần mềm sau này · chưa có",
};

export type CustomOption = { title: string; body: string; status: CustomStatus };

export const CUSTOMIZATION: readonly CustomOption[] = [
  {
    title: "Đích đến số có thể cấu hình",
    body: "Mỗi thẻ chuyển hướng tới một đường dẫn hoặc mở hồ sơ, và đổi được trực tuyến mà không ghi lại chip.",
    status: "design",
  },
  {
    title: "Mã QR và mã thẻ riêng",
    body: "Mặt sau in mã QR và mã thẻ riêng cho từng chiếc, dùng khi điện thoại không có NFC.",
    status: "design",
  },
  {
    title: "Bộ mica bảo vệ",
    body: "Hai tấm mica trong che hai mặt PCB, là phụ kiện tùy chọn có thể tháo rời.",
    status: "design",
  },
  {
    title: "Nhận diện thương hiệu trên PCB",
    body: "Logo hoặc tên thương hiệu bằng lớp in silkscreen hay đồng mạ ENIG, đặt trong vùng nhận diện của thẻ.",
    status: "proposed",
  },
  {
    title: "Màu và họa tiết PCB",
    body: "Họa tiết đường mạch hoặc màu solder mask theo nhận diện doanh nghiệp, cần kiểm tra lại vùng ăng-ten NFC.",
    status: "proposed",
  },
  {
    title: "Tên từng người",
    body: "In hoặc khắc tên riêng trên từng thẻ cho đội ngũ hoặc diễn giả.",
    status: "proposed",
  },
  {
    title: "Bao bì quà tặng",
    body: "Ý tưởng hộp và thiệp đi kèm theo thương hiệu cho bộ quà đối tác.",
    status: "proposed",
  },
  {
    title: "Gói Business",
    body: "Quản trị tập trung, quản lý nhóm, cập nhật hàng loạt và xuất dữ liệu. Đây là dịch vụ phần mềm định kỳ, tách riêng khỏi đơn đặt thẻ và chưa được triển khai.",
    status: "later",
  },
];
