/**
 * Usage guide content for /docs. Phone guidance follows the official sources listed in
 * docs/HARDWARE.md (“Phone guidance references”): no read distance, timing or universal
 * compatibility claims. Sections 04–08 describe the planned /manage portal (docs/SPEC.md).
 */

/** release: applies once cards ship · planned: describes the portal still being built. */
export type DocStatus = "release" | "planned";

export type DocIllustration = "iphone" | "android" | "qr" | "activation" | "redirect" | "pin" | "lost" | "handover";

export type DocSection = {
  id: string;
  index: string;
  title: string;
  /** Short label used in the table of contents. */
  short: string;
  status: DocStatus;
  lead: string;
  steps?: readonly string[];
  notes?: readonly string[];
  illustration?: DocIllustration;
  troubleshooting?: readonly { problem: string; fix: string }[];
};

export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  release: "Áp dụng khi thẻ phát hành",
  planned: "Dự kiến · trang quản lý đang xây dựng",
};

export const DOC_SECTIONS: readonly DocSection[] = [
  {
    id: "iphone",
    index: "01",
    title: "Cách sử dụng NFC trên iPhone",
    short: "NFC trên iPhone",
    status: "release",
    lead: "iPhone XS trở lên tự đọc thẻ NFC khi màn hình đang sáng, không cần cài hay mở ứng dụng nào.",
    steps: [
      "Mở khóa iPhone và để màn hình sáng.",
      "Đưa phần đầu iPhone (cạnh trên, mặt lưng) lại gần vùng “TAP HERE” trên thẻ. Không cần ấn mạnh hay chạm hẳn vào thẻ.",
      "Giữ yên một chút cho tới khi thông báo hiện ở đầu màn hình.",
      "Nhấn vào thông báo để mở trang của chủ thẻ trong trình duyệt.",
    ],
    notes: [
      "iPhone tạm không đọc thẻ khi đang dùng camera hoặc Apple Pay và Ví, khi bật Chế độ máy bay, hoặc khi máy chưa được mở khóa lần nào sau khi khởi động lại.",
      "iPhone đời trước iPhone XS có thể không đọc thẻ theo cách này. Khi đó hãy quét mã QR ở mặt sau.",
    ],
    illustration: "iphone",
  },
  {
    id: "android",
    index: "02",
    title: "Cách sử dụng NFC trên Android",
    short: "NFC trên Android",
    status: "release",
    lead: "Điện thoại Android có NFC đọc được đường dẫn trên thẻ khi NFC đang bật. Vị trí ăng-ten NFC khác nhau theo từng hãng và từng dòng máy.",
    steps: [
      "Mở Cài đặt, gõ “NFC” vào ô tìm kiếm và bật mục này lên. Tên và vị trí mục có thể khác nhau tùy máy.",
      "Mở khóa điện thoại.",
      "Đưa mặt lưng máy lại gần vùng “TAP HERE”, bắt đầu từ phần giữa hoặc phần trên của lưng máy.",
      "Nếu chưa thấy gì, di chuyển máy chậm quanh vùng chạm, rồi giữ yên vài giây khi tìm đúng chỗ.",
      "Mở thông báo hoặc trang vừa hiện lên.",
    ],
    notes: [
      "Ốp lưng dày hoặc di chuyển máy quá nhanh có thể làm gián đoạn tín hiệu NFC. Hãy thử tháo ốp.",
      "Một số máy Android không có NFC. Mã QR ở mặt sau luôn mở cùng một địa chỉ.",
    ],
    illustration: "android",
  },
  {
    id: "qr",
    index: "03",
    title: "Quét mã QR dự phòng",
    short: "Mã QR dự phòng",
    status: "release",
    lead: "Mỗi thẻ in một mã QR riêng ở mặt sau. Mã QR mở đúng địa chỉ mà lần chạm NFC sẽ mở.",
    steps: [
      "Mở camera hoặc ứng dụng quét mã trên điện thoại.",
      "Hướng camera vào mã QR ở mặt sau thẻ.",
      "Nhấn vào đường dẫn hiện ra để mở trang.",
    ],
    notes: [
      "Cả NFC và QR đều cần kết nối Internet. Thẻ chỉ chứa đường dẫn; nội dung nằm trên máy chủ.",
      "Dùng QR khi điện thoại không có NFC hoặc khi chưa tìm được vị trí ăng-ten.",
    ],
    illustration: "qr",
  },
  {
    id: "kich-hoat",
    index: "04",
    title: "Kích hoạt thẻ lần đầu",
    short: "Kích hoạt lần đầu",
    status: "planned",
    lead: "Thẻ mới chưa có nội dung. Lần chạm hoặc quét đầu tiên sẽ mở trang thiết lập.",
    steps: [
      "Chạm hoặc quét thẻ. Trang quản lý mở ra với mã thẻ đã điền sẵn.",
      "Nhập mã PIN 6 số in trong phiếu kích hoạt đi kèm thẻ.",
      "Chọn kiểu nội dung: Chuyển hướng tới một đường dẫn, hoặc Hồ sơ với tên, chức danh và liên kết.",
      "Xem trước đúng những gì người khác sẽ thấy, rồi xác nhận công khai nội dung.",
      "Lưu. Lần lưu thành công đầu tiên kích hoạt thẻ. Chạm thử lại để kiểm tra.",
    ],
    notes: ["Chỉ đăng nhập thì thẻ vẫn chưa kích hoạt. Thẻ chỉ hoạt động sau khi bạn lưu nội dung."],
    illustration: "activation",
  },
  {
    id: "doi-duong-dan",
    index: "05",
    title: "Thay đổi đường dẫn và hồ sơ",
    short: "Đổi đường dẫn",
    status: "planned",
    lead: "Chip NFC và mã QR luôn trỏ về cùng một địa chỉ cố định của thẻ. Bạn đổi nơi đến trực tuyến, không cần ghi lại chip.",
    steps: [
      "Vào vagalab.vn/manage và đăng nhập bằng mã thẻ cùng mã PIN.",
      "Sửa đường dẫn hoặc thông tin hồ sơ, rồi xem trước.",
      "Lưu. Lần chạm tiếp theo sẽ mở nội dung mới.",
    ],
    notes: [
      "Đổi giữa Chuyển hướng và Hồ sơ sẽ thay thế hoàn toàn cấu hình cũ. Trang quản lý sẽ hỏi lại trước khi lưu.",
      "Không lưu bản nháp trong trình duyệt. Khi phiên đăng nhập hết hạn, hãy đăng nhập lại.",
    ],
    illustration: "redirect",
  },
  {
    id: "ma-pin",
    index: "06",
    title: "Quản lý mã PIN",
    short: "Mã PIN",
    status: "planned",
    lead: "Mã PIN 6 số là chìa khóa để sửa thẻ. PIN không in trên PCB, không nằm trong mã QR hay đường dẫn, mà chỉ có trong phiếu kích hoạt.",
    steps: [
      "Cất phiếu kích hoạt ở nơi riêng tư, tách khỏi thẻ.",
      "Đổi PIN trong trang quản lý sau lần đăng nhập đầu tiên.",
      "Lưu PIN mới ở nơi an toàn. Sau khi đổi, PIN trên phiếu không còn dùng được.",
    ],
    notes: [
      "Số lần nhập sai bị giới hạn. Nhập sai quá nhiều lần thì phải chờ rồi mới thử lại được.",
      "Đổi PIN sẽ đăng xuất mọi phiên đang mở.",
      "VagaLab không xem được và không khôi phục được PIN đã đổi, cũng không có cách mở khóa thay bạn.",
    ],
    illustration: "pin",
  },
  {
    id: "bao-mat",
    index: "07",
    title: "Chế độ báo mất",
    short: "Chế độ báo mất",
    status: "planned",
    lead: "Khi thất lạc thẻ, bật chế độ báo mất để người nhặt được thấy lời nhắn và nút gọi cho bạn thay vì nội dung thường ngày.",
    steps: [
      "Đăng nhập trang quản lý.",
      "Bật Báo mất, nhập số điện thoại liên hệ và một lời nhắn ngắn nếu muốn.",
      "Xác nhận công khai số điện thoại trong thời gian báo mất.",
      "Khi tìm lại thẻ, tắt Báo mất. Số điện thoại và lời nhắn bị xóa, nội dung cũ hiện trở lại.",
    ],
    notes: ["Không có định vị GPS. Trang báo mất chỉ hiện lời nhắn và nút gọi, không hiện nội dung cũ."],
    illustration: "lost",
  },
  {
    id: "chuyen-giao",
    index: "08",
    title: "Chuyển giao thẻ cho người khác",
    short: "Chuyển giao thẻ",
    status: "planned",
    lead: "Trước khi trao thẻ, hãy xóa nội dung và đặt PIN mới để người nhận có quyền quản lý riêng.",
    steps: [
      "Đăng nhập, chọn Xóa nội dung và xác nhận bằng PIN hiện tại.",
      "Đặt một PIN tạm mới.",
      "Trao thẻ và PIN tạm cho người nhận một cách riêng tư.",
      "Người nhận đăng nhập và đổi PIN ngay.",
    ],
    notes: [
      "Xóa nội dung sẽ đăng xuất mọi phiên. Danh bạ đã tải, ảnh chụp màn hình hay bản lưu trên máy người khác không thể thu hồi.",
      "Không ai nhận quyền sở hữu thẻ chỉ bằng mã thẻ công khai.",
    ],
    illustration: "handover",
  },
  {
    id: "su-co",
    index: "09",
    title: "Xử lý sự cố thường gặp",
    short: "Xử lý sự cố",
    status: "release",
    lead: "Phần lớn lỗi khi chạm đến từ vị trí cầm máy, ốp lưng hoặc cài đặt. Mã QR luôn là cách dự phòng.",
    troubleshooting: [
      {
        problem: "Chạm mà không thấy thông báo",
        fix: "Mở khóa và bật sáng màn hình, kiểm tra NFC đã bật (Android), rồi đưa máy chậm quanh vùng “TAP HERE”. Nếu vẫn không được, quét mã QR.",
      },
      {
        problem: "iPhone không phản hồi",
        fix: "Đóng camera, Apple Pay và Ví, tắt Chế độ máy bay. iPhone đời trước iPhone XS hãy dùng mã QR.",
      },
      {
        problem: "Ốp lưng dày hoặc có kim loại",
        fix: "Tháo ốp rồi thử lại.",
      },
      {
        problem: "Nhiều thẻ để chồng lên nhau",
        fix: "Tách riêng từng thẻ khi chạm. Điện thoại có thể không đọc được khi nhiều thẻ nằm sát nhau.",
      },
      {
        problem: "Trang không tải",
        fix: "Kiểm tra kết nối Internet. NFC và QR chỉ chứa đường dẫn, nội dung được tải từ máy chủ.",
      },
      {
        problem: "Quên mã PIN",
        fix: "Nếu chưa đổi, PIN gốc vẫn nằm trên phiếu kích hoạt. Nếu đã đổi rồi quên, VagaLab không khôi phục được PIN; hãy liên hệ hỗ trợ để trao đổi về việc thay thẻ.",
      },
      {
        problem: "Thấy nội dung đáng ngờ trên một thẻ",
        fix: "Kênh báo cáo nội dung sẽ được công bố trên trang này trước khi thẻ phát hành.",
      },
    ],
  },
];
