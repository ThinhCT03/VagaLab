/**
 * Draft privacy notice (Vietnamese). Statements under "current" describe what the code in this
 * repository does today; "planned" describes the card platform as specified in docs/SPEC.md and
 * docs/SECURITY.md. Retention figures appear only where SECURITY.md defines them and are labelled
 * as design targets. Operator details stay visibly pending: never fill them with plausible values.
 * Final legal and operator review belongs to roadmap slice 7.
 */

export type PrivacyScope = "current" | "planned" | "pending";

export const PRIVACY_SCOPE_LABEL: Record<PrivacyScope, string> = {
  current: "Hiện tại",
  planned: "Dự kiến",
  pending: "Chờ xác nhận",
};

export type PrivacyBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: readonly string[] }
  | { kind: "pending"; items: readonly string[] }
  | { kind: "links"; items: readonly { label: string; href: string; note: string }[] };

export type PrivacySection = {
  id: string;
  index: string;
  title: string;
  /** Short label for the table of contents. */
  short: string;
  scope: PrivacyScope;
  blocks: readonly PrivacyBlock[];
};

export const PRIVACY_DRAFT = {
  status: "Bản nháp",
  date: "13/12/2026",
  notice:
    "Đây là bản nháp để minh bạch về cách website đang hoạt động và cách nền tảng thẻ dự kiến xử lý dữ liệu. Bản nháp chưa phải chính sách chính thức, chưa được tư vấn pháp lý duyệt và chưa xác nhận tuân thủ bất kỳ quy định nào.",
} as const;

export const LEGAL_REFERENCES = [
  {
    label: "Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15",
    href: "https://chinhphu.vn/?docid=214590&pageid=27160",
    note: "Ban hành 26/06/2025, hiệu lực từ 01/01/2026.",
  },
  {
    label: "Nghị định 356/2025/NĐ-CP",
    href: "https://vanban.chinhphu.vn/?docid=216387&pageid=27160",
    note: "Quy định chi tiết Luật Bảo vệ dữ liệu cá nhân, ban hành 31/12/2025, hiệu lực từ 01/01/2026.",
  },
  {
    label: "Luật Thương mại điện tử số 122/2025/QH15",
    href: "https://vanban.chinhphu.vn/?classid=1&docid=216503&pageid=27160",
    note: "Liên quan đến việc giới thiệu và bán sản phẩm trực tuyến.",
  },
] as const;

export const PRIVACY_SECTIONS: readonly PrivacySection[] = [
  {
    id: "pham-vi",
    index: "01",
    title: "Giới thiệu và phạm vi",
    short: "Phạm vi",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "Bản nháp này áp dụng cho website VagaLab (trang chủ, hướng dẫn, trang doanh nghiệp và trang quản lý thẻ) và cho nền tảng thẻ Signature NFC Card khi thẻ được phát hành.",
      },
      {
        kind: "p",
        text: "Mỗi mục được đánh dấu “Hiện tại” nếu mô tả cách website đang hoạt động, “Dự kiến” nếu mô tả nền tảng thẻ đang được xây dựng, hoặc “Chờ xác nhận” nếu thông tin chưa được quyết định. Thẻ chưa phát hành và trang quản lý chưa hoạt động, nên các mục dự kiến chưa xử lý dữ liệu thật của ai.",
      },
      {
        kind: "p",
        text: "Bản nháp đang được đối chiếu với các văn bản dưới đây. Việc liệt kê không có nghĩa VagaLab đã đáp ứng đầy đủ các văn bản này; phần rà soát pháp lý sẽ hoàn tất trước khi ra mắt.",
      },
      { kind: "links", items: LEGAL_REFERENCES },
    ],
  },
  {
    id: "truy-cap",
    index: "02",
    title: "Dữ liệu khi bạn truy cập website",
    short: "Truy cập website",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "Website được phục vụ qua hạ tầng Cloudflare. Như mọi máy chủ web, hạ tầng này nhận dữ liệu kỹ thuật của mỗi lượt truy cập, ví dụ địa chỉ IP, thông tin trình duyệt, đường dẫn được yêu cầu và thời điểm, để trả trang về cho bạn và chống lạm dụng. Nhật ký của nhà cung cấp hạ tầng tuân theo điều khoản của họ.",
      },
      {
        kind: "list",
        items: [
          "Các trang công khai không đặt cookie, không dùng công cụ phân tích hay theo dõi quảng cáo và không tải mã của bên thứ ba.",
          "Phông chữ được lưu cùng website, nên trình duyệt không gửi yêu cầu tới dịch vụ phông chữ bên ngoài.",
          "Nếu bạn chọn giao diện sáng, lựa chọn đó được giữ trong trình duyệt của bạn (localStorage) và không gửi đi đâu. Chuyển lại giao diện tối sẽ xóa lựa chọn này.",
          "Mã xử lý của VagaLab chỉ ghi các nhãn lỗi cố định, không ghi nội dung yêu cầu, đường dẫn thẻ, cookie hay mã PIN.",
        ],
      },
      { kind: "pending", items: ["Thời hạn lưu nhật ký của nhà cung cấp hạ tầng"] },
    ],
  },
  {
    id: "minh-hoa",
    index: "03",
    title: "Các bản minh họa tương tác",
    short: "Bản minh họa",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "Phần “Tính năng” trên trang chủ và phần xem thử thương hiệu trên trang doanh nghiệp cho phép bạn gõ tên, chức danh hoặc tên thương hiệu để xem trước. Những gì bạn gõ chỉ nằm trong bộ nhớ của tab trình duyệt và mất khi bạn tải lại trang.",
      },
      {
        kind: "list",
        items: [
          "Nội dung không được gửi lên máy chủ, không lưu vào bộ nhớ trình duyệt và không được dùng để tạo thẻ.",
          "Mô phỏng chạm NFC không yêu cầu quyền NFC, vị trí hay danh bạ trên điện thoại.",
          "Thông tin ngân hàng và số điện thoại trong bản minh họa là dữ liệu hư cấu.",
        ],
      },
    ],
  },
  {
    id: "loi-nhan",
    index: "04",
    title: "Sao chép lời nhắn và liên hệ",
    short: "Lời nhắn",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "Khung soạn lời nhắn ghép các lựa chọn của bạn thành một đoạn văn bản. Website không có biểu mẫu gửi đi và không thu thập email hay số điện thoại.",
      },
      {
        kind: "list",
        items: [
          "Website chỉ ghi vào bộ nhớ tạm khi bạn nhấn “Sao chép lời nhắn”, và không đọc bộ nhớ tạm của bạn.",
          "Tên thương hiệu bạn gõ trong phần xem thử không được đưa vào lời nhắn.",
          "Mã chiến dịch trên đường dẫn (tham số ma) chỉ được thêm vào lời nhắn nếu nằm trong danh sách mã đã cấu hình; giá trị khác bị bỏ qua.",
          "Bạn tự gửi lời nhắn qua Zalo hoặc Messenger khi kênh được công bố. Khi đó nội dung và tài khoản của bạn được xử lý theo chính sách của nền tảng đó.",
        ],
      },
    ],
  },
  {
    id: "du-lieu-the",
    index: "05",
    title: "Dữ liệu của thẻ NFC",
    short: "Dữ liệu thẻ",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "Chip NFC và mã QR trên thẻ chỉ chứa một đường dẫn cố định có mã thẻ. Chip không chứa hồ sơ, số tài khoản hay mã PIN. Nội dung bạn chọn hiển thị được lưu trên máy chủ và có thể đổi bất cứ lúc nào.",
      },
      {
        kind: "list",
        items: [
          "Nội dung đang hiển thị: đường dẫn chuyển hướng, hồ sơ, thông tin chuyển khoản hoặc thông tin báo mất, tùy chế độ bạn chọn.",
          "Xác nhận đồng ý công khai nội dung và bộ đếm “Lượt mở”, chỉ chủ thẻ xem được.",
          "Bộ đếm chỉ là số lượt mở ước tính; hệ thống không ghi danh tính người mở thẻ.",
        ],
      },
    ],
  },
  {
    id: "ho-so",
    index: "06",
    title: "Thông tin hồ sơ công khai",
    short: "Hồ sơ công khai",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "Hồ sơ và đường dẫn bạn lưu được hiển thị cho bất kỳ ai có đường dẫn của thẻ, kể cả người nhặt được thẻ hoặc nhận ảnh chụp mã QR. Trang quản lý sẽ ghi rõ: “Ai có đường dẫn cũng có thể xem”.",
      },
      {
        kind: "list",
        items: [
          "Chỉ những trường đang được dùng mới hiển thị công khai. Nội dung cũ bị thay khi bạn lưu.",
          "Đừng đặt thông tin bạn không muốn công khai vào hồ sơ.",
        ],
      },
    ],
  },
  {
    id: "id-pin",
    index: "07",
    title: "Mã thẻ (ID) và mã PIN",
    short: "ID và PIN",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "Mỗi thẻ có một mã ID công khai và một mã PIN sáu chữ số in trên phiếu kích hoạt đi kèm. PIN không in trên thẻ hay mã QR.",
      },
      {
        kind: "list",
        items: [
          "Hệ thống chỉ lưu một giá trị kiểm tra được tạo từ PIN, không lưu chính mã PIN và không bao giờ hiển thị lại PIN.",
          "VagaLab không bao giờ hỏi mã PIN qua tin nhắn.",
          "Số lần nhập PIN bị giới hạn theo thẻ và theo nguồn truy cập. Hệ thống đếm bằng giá trị đã mã hóa và không lưu địa chỉ IP gốc trong cơ sở dữ liệu ứng dụng.",
          "Sau khi bạn đổi PIN, PIN cũ không thể khôi phục.",
        ],
      },
    ],
  },
  {
    id: "vietqr",
    index: "08",
    title: "Thông tin VietQR tùy chọn",
    short: "VietQR",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "Nếu bạn bật chế độ chuyển khoản, tên ngân hàng, số tài khoản và tên chủ tài khoản sẽ hiển thị công khai cho người mở thẻ để họ chuyển khoản cho bạn. Tính năng này chỉ mở khi đã kiểm tra xong với ứng dụng ngân hàng.",
      },
      {
        kind: "list",
        items: [
          "VagaLab không xử lý giao dịch, không giữ tiền và không xác minh danh tính.",
          "Thông tin tài khoản không được đưa vào đường dẫn của bên thứ ba hay nhật ký.",
        ],
      },
    ],
  },
  {
    id: "bao-mat",
    index: "09",
    title: "Liên hệ ở chế độ báo mất",
    short: "Báo mất",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "Khi bạn bật chế độ báo mất, lời nhắn và số điện thoại liên hệ bạn nhập sẽ hiển thị cho người nhặt được thẻ.",
      },
      {
        kind: "list",
        items: [
          "Số điện thoại chỉ hiển thị khi thẻ đang ở chế độ báo mất và bị xóa khi bạn tắt chế độ này hoặc xóa thẻ.",
          "Mỗi lần bật, bạn phải xác nhận đồng ý công khai.",
          "Nền tảng không thu thập vị trí của thẻ, của bạn hay của người nhặt được thẻ.",
        ],
      },
    ],
  },
  {
    id: "phien",
    index: "10",
    title: "Phiên đăng nhập và bảo mật",
    short: "Phiên đăng nhập",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "Khi bạn đăng nhập trang quản lý bằng ID và PIN, trình duyệt nhận một cookie phiên bắt buộc để giữ trạng thái đăng nhập. Cookie này chỉ dùng cho trang quản lý và không dùng để theo dõi.",
      },
      {
        kind: "list",
        items: [
          "Phiên hết hạn sau tối đa 2 giờ. Máy chủ chỉ lưu giá trị băm của mã phiên.",
          "Đổi PIN, xóa thẻ hoặc đăng xuất sẽ kết thúc phiên tương ứng; đổi PIN và xóa thẻ kết thúc mọi phiên của thẻ.",
          "Trang quản lý không được lưu trong bộ nhớ đệm và không được công cụ tìm kiếm lập chỉ mục.",
        ],
      },
    ],
  },
  {
    id: "luu-giu",
    index: "11",
    title: "Lưu giữ và xóa dữ liệu",
    short: "Lưu giữ và xóa",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "Các thời hạn dưới đây là mục tiêu thiết kế, chưa được xác nhận cho vận hành thật.",
      },
      {
        kind: "list",
        items: [
          "Phiên đăng nhập: hết hạn sau 2 giờ.",
          "Bộ đếm giới hạn số lần nhập PIN: hết hạn sau 15 phút.",
          "Dữ liệu chẩn đoán: đề xuất giữ 7 ngày ở dạng tổng hợp, không chứa nội dung yêu cầu, đường dẫn thẻ, cookie hay PIN.",
          "Xóa thẻ sẽ xóa nội dung, thông tin báo mất, xác nhận đồng ý và bộ đếm. ID và giá trị kiểm tra PIN được giữ để thẻ dùng lại được.",
        ],
      },
      {
        kind: "p",
        text: "Xóa thẻ không thể thu hồi những gì người khác đã lưu hoặc nhận trước đó, như danh bạ đã tải về, ảnh chụp màn hình hay trang đã mở.",
      },
      {
        kind: "pending",
        items: [
          "Thời hạn lưu bản sao lưu",
          "Quy trình ngừng sử dụng thẻ vĩnh viễn",
          "Thời hạn lưu trao đổi bán hàng qua Zalo hoặc Messenger",
        ],
      },
    ],
  },
  {
    id: "dich-vu-ngoai",
    index: "12",
    title: "Dịch vụ bên ngoài",
    short: "Dịch vụ bên ngoài",
    scope: "current",
    blocks: [
      {
        kind: "list",
        items: [
          "Cloudflare: phục vụ website, xử lý yêu cầu và, khi nền tảng thẻ hoạt động, lưu dữ liệu thẻ.",
          "Zalo và Messenger: chỉ khi bạn chủ động mở để gửi lời nhắn. Trình duyệt có thể cho nền tảng đó biết bạn đến từ website VagaLab.",
          "Đường dẫn bên ngoài trong hồ sơ hoặc chế độ chuyển hướng do chủ thẻ chọn. Trang đích có chính sách riêng.",
        ],
      },
      { kind: "pending", items: ["Vị trí lưu trữ dữ liệu và danh sách bên xử lý dữ liệu cho vận hành thật"] },
    ],
  },
  {
    id: "quyen",
    index: "13",
    title: "Quyền của bạn và cách gửi yêu cầu",
    short: "Quyền của bạn",
    scope: "pending",
    blocks: [
      {
        kind: "p",
        text: "Pháp luật về bảo vệ dữ liệu cá nhân quy định các quyền của chủ thể dữ liệu, như được biết về việc xử lý, đồng ý hoặc rút lại đồng ý, truy cập, chỉnh sửa và yêu cầu xóa dữ liệu. Khi nền tảng thẻ hoạt động, chủ thẻ có thể tự sửa, tắt chế độ báo mất hoặc xóa nội dung trong trang quản lý.",
      },
      {
        kind: "p",
        text: "Hiện website không lưu dữ liệu cá nhân của khách truy cập trong cơ sở dữ liệu của VagaLab. Kênh tiếp nhận yêu cầu về dữ liệu và báo cáo nội dung vi phạm sẽ được công bố trước khi thẻ phát hành.",
      },
      { kind: "pending", items: ["Kênh gửi yêu cầu về dữ liệu cá nhân", "Thời hạn phản hồi yêu cầu", "Kênh báo cáo nội dung vi phạm"] },
    ],
  },
  {
    id: "van-hanh",
    index: "14",
    title: "Đơn vị vận hành và liên hệ",
    short: "Đơn vị vận hành",
    scope: "pending",
    blocks: [
      {
        kind: "p",
        text: "Thông tin đơn vị chịu trách nhiệm vận hành VagaLab sẽ được công bố đầy đủ trước khi mở bán.",
      },
      {
        kind: "pending",
        items: ["Tên đơn vị vận hành", "Thông tin đăng ký kinh doanh", "Địa chỉ liên hệ", "Email hoặc kênh liên hệ chính thức"],
      },
    ],
  },
  {
    id: "cap-nhat",
    index: "15",
    title: "Cập nhật chính sách",
    short: "Cập nhật",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "Bản nháp này sẽ được sửa khi nền tảng thay đổi hoặc sau khi rà soát pháp lý. Phiên bản chính thức sẽ ghi ngày hiệu lực ở đầu trang, và các thay đổi quan trọng sẽ được nêu rõ trên trang này.",
      },
    ],
  },
];
