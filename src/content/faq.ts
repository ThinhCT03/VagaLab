/**
 * FAQ content for the storefront. Answers follow docs/SPEC.md, docs/HARDWARE.md and docs/SECURITY.md:
 * no compatibility guarantee, water or scratch rating, warranty, lifetime promise, PIN recovery or
 * measured LED figures. The amber LED wording is the owner-approved exception (docs/HARDWARE.md).
 * Prices come from public config, never typed here.
 */
import { PRICING, formatPrice, type PriceTier } from "../lib/public-config";

export type FaqItem = { id: string; question: string; answer: readonly string[] };
export type FaqGroup = { id: string; title: string; items: readonly FaqItem[] };

function tier(id: PriceTier["id"]): PriceTier {
  const found = PRICING.tiers.find((t) => t.id === id);
  if (!found) throw new Error(`missing price tier ${id}`);
  return found;
}

const basic = tier("basic");
const pro = tier("pro");

export const FAQ_GROUPS: readonly FaqGroup[] = [
  {
    id: "san-pham",
    title: "Sản phẩm và công nghệ",
    items: [
      {
        id: "tuong-thich",
        question: "Điện thoại của tôi có sử dụng được VagaLab không?",
        answer: [
          "Thẻ chứa một đường dẫn web chuẩn NFC, loại mà phần lớn điện thoại có NFC đọc được: chạm phần lưng máy vào vùng “TAP HERE”, rồi mở thông báo hiện lên. Một số máy Android cần bật NFC trong cài đặt.",
          "Thẻ đang ở giai đoạn mẫu thử nên VagaLab chưa cam kết dòng máy nào. Danh sách điện thoại đã thử thực tế sẽ được công bố sau khi đo trên mẫu. Nếu chạm không được, mã QR ở mặt sau luôn mở cùng một địa chỉ.",
        ],
      },
      {
        id: "pin",
        question: "Thẻ có cần pin hay sạc điện không?",
        answer: [
          "Không. Thẻ không có pin và không cần sạc: chip NFC và đèn LED amber lấy năng lượng từ trường RF của điện thoại khi bạn chạm.",
          "Độ sáng của đèn và khoảng cách đọc sẽ được đo và công bố sau khi thử trên mẫu thật.",
        ],
      },
      {
        id: "khong-nfc",
        question: "Nếu điện thoại không có NFC thì sao?",
        answer: [
          "Mặt sau thẻ in mã QR riêng. Mở camera hoặc ứng dụng quét mã, quét mã QR là tới đúng trang mà lần chạm NFC sẽ mở. Cả hai cách đều cần kết nối Internet.",
        ],
      },
      {
        id: "chiu-nuoc",
        question: "Thẻ có chống nước và chống trầy xước không?",
        answer: [
          "Chưa thể khẳng định. Thẻ là bo mạch FR4 với lớp phủ solder mask đen và đồng mạ ENIG, nhưng khả năng chịu nước, độ ẩm và trầy xước sẽ chỉ được công bố sau khi kiểm tra trên mẫu.",
          "Trong lúc chờ, hãy tránh ngâm nước, bẻ cong hay để thẻ cọ xát với chìa khóa kim loại. Bộ mica trong suốt là phụ kiện tùy chọn, che cả hai mặt PCB.",
        ],
      },
    ],
  },
  {
    id: "su-dung",
    title: "Sử dụng và bảo mật",
    items: [
      {
        id: "ung-dung",
        question: "Tôi có cần cài ứng dụng không?",
        answer: [
          "Không. Người nhận chỉ cần trình duyệt trên điện thoại. Bạn quản lý thẻ tại trang vagalab.vn/manage bằng mã thẻ và mã PIN, không cần tạo tài khoản hay nhập email.",
        ],
      },
      {
        id: "doi-duong-dan",
        question: "Tôi có thể thay đổi đường dẫn bao nhiêu lần?",
        answer: [
          `Gói Basic dự kiến cho đổi đường dẫn miễn phí. Bạn đổi trực tuyến trong trang quản lý, chip NFC và mã QR giữ nguyên; lần mở tiếp theo sẽ tới địa chỉ mới.`,
        ],
      },
      {
        id: "nguoi-khac",
        question: "Người khác có thể thay đổi thông tin thẻ của tôi không?",
        answer: [
          "Muốn sửa nội dung phải có mã PIN 6 số đi kèm thẻ. PIN không in trên PCB hay trong mã QR mà nằm trong phiếu kích hoạt riêng, và số lần nhập sai bị giới hạn. Hãy cất phiếu PIN cẩn thận và đổi PIN khi trao lại thẻ cho người khác.",
          "Nội dung bạn công khai thì ai có đường dẫn cũng xem được, nên đừng đặt thông tin riêng tư lên thẻ.",
        ],
      },
      {
        id: "quen-pin",
        question: "Nếu tôi quên mã PIN thì sao?",
        answer: [
          "VagaLab không xem được và không khôi phục được PIN, cũng không có cách mở khóa thay bạn. Nếu bạn chưa đổi PIN, mã gốc vẫn nằm trên phiếu kích hoạt.",
          "Nếu đã đổi PIN rồi quên, bạn có thể liên hệ hỗ trợ để trao đổi về việc thay thẻ. Hãy lưu PIN ở nơi an toàn ngay khi đổi.",
        ],
      },
    ],
  },
  {
    id: "gia",
    title: "Giá và dịch vụ",
    items: [
      {
        id: "basic-pro",
        question: "Gói Basic và Pro khác nhau như thế nào?",
        answer: [
          `Basic (${formatPrice(basic.price)}, ${basic.unit.toLowerCase()}) gồm chiếc thẻ và các tính năng chính: đổi link, hồ sơ cơ bản và vCard, VietQR, chế độ báo mất và trang quản lý.`,
          `Pro (${formatPrice(pro.price)}/năm, chưa gồm thẻ) là gói nâng cấp phần mềm tùy chọn, thêm hồ sơ Premium, Smart Rules, thống kê, Lead Capture và xuất CSV.`,
          `Cả hai đều dự kiến ra mắt năm ${basic.availability} và hiện chưa mở bán. Giá là giá mục tiêu, có thể thay đổi trước khi bán.`,
        ],
      },
      {
        id: "het-pro",
        question: "Nếu tôi ngừng gia hạn Pro thì thẻ còn hoạt động không?",
        answer: [
          "Có. Hết hạn Pro, thẻ vẫn chạy với các tính năng Basic; chỉ các tính năng riêng của Pro tạm ngừng. Phần cứng không đổi khi bạn nâng cấp hay ngừng nâng cấp.",
        ],
      },
    ],
  },
];
