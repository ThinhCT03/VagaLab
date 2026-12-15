import type { CardStatus } from "@shared/card-state";
import type { DestinationProblem } from "@shared/destination-url";
import type { ApiFailure } from "./portal-api";

/** Vietnamese copy for the owner portal. Failure text stays generic: it never says whether a card exists. */
export const COPY = {
  checking: "Đang kiểm tra phiên đăng nhập…",
  signInTitle: "Mở khóa thẻ của bạn",
  signInLead: "Nhập ID in trên thẻ và mã PIN 6 số trong phong bì kích hoạt. PIN không bao giờ được lưu trên trình duyệt.",
  cardIdLabel: "ID thẻ",
  cardIdHint: "6 ký tự, không có số 0, số 1, chữ I hay chữ O.",
  pinLabel: "PIN",
  pinHint: "6 chữ số, giữ nguyên số 0 ở đầu.",
  submit: "Mở khóa cấu hình thẻ",
  submitting: "Đang mở khóa…",
  showPin: "Hiện PIN",
  hidePin: "Ẩn PIN",
  logout: "Đăng xuất",
  loggingOut: "Đang đăng xuất…",
  retry: "Thử lại",
  invalidCardId: "ID thẻ gồm đúng 6 ký tự chữ và số, không có 0, 1, I hoặc O.",
  invalidPin: "PIN gồm đúng 6 chữ số.",
  wrongCredentials: "ID thẻ hoặc PIN không đúng. Hãy kiểm tra lại phong bì kích hoạt.",
  unavailable: "Dịch vụ quản lý tạm thời gián đoạn. Vui lòng thử lại sau ít phút.",
  network: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
  unexpected: "Đã có lỗi ngoài dự kiến. Vui lòng tải lại trang và thử lại.",
  signedOut: "Đã đăng xuất.",
  expired: "Phiên đăng nhập đã hết hạn. Hãy nhập lại ID thẻ và PIN.",
  logoutFailed: "Chưa đăng xuất được vì không kết nối được máy chủ. Thử lại, hoặc đóng trình duyệt nếu dùng máy chung.",
  pinChanged: "Đã đổi PIN. Mọi phiên đăng nhập của thẻ đã kết thúc; hãy đăng nhập bằng PIN mới.",
  signedInLabel: "Đang đăng nhập",
  plannedFeatures: "Trang Bio, VietQR và chế độ báo mất đang được phát triển, chưa dùng được. Hiện thẻ hỗ trợ chuyển hướng trực tiếp.",
  suspended:
    "Thẻ đang tạm khóa để kiểm tra: đường dẫn thẻ tạm thời không mở được và chưa thể lưu thay đổi. Bạn vẫn có thể đổi PIN, xóa dữ liệu và đăng xuất.",
  setupIntro: "Thẻ này chưa được kích hoạt. Đăng nhập bằng ID và PIN trong phong bì để chọn nơi thẻ sẽ mở.",
  wiped: "Đã xóa dữ liệu thẻ. Thẻ trở về trạng thái chưa kích hoạt và mọi phiên đã đăng xuất. PIN hiện tại vẫn dùng được.",
  changePinTitle: "Đổi PIN",
  changePinLead: "Sau khi đổi, mọi thiết bị đang đăng nhập thẻ này sẽ bị đăng xuất. PIN cũ không thể khôi phục.",
  currentPinLabel: "PIN hiện tại",
  newPinLabel: "PIN mới",
  confirmPinLabel: "Nhập lại PIN mới",
  changePinSubmit: "Đổi PIN",
  changingPin: "Đang đổi PIN…",
  wrongCurrentPin: "PIN hiện tại không đúng.",
  samePin: "PIN mới phải khác PIN hiện tại.",
  confirmMismatch: "Hai lần nhập PIN mới chưa khớp.",
  conflict: "Thẻ vừa được thay đổi ở nơi khác. Thông tin đã được tải lại; hãy thử lại.",
  saveConflict: "Thẻ đã được thay đổi ở một phiên khác nên thay đổi của bạn chưa được lưu. Tải lại để xem bản mới nhất (bản nháp của bạn sẽ bị bỏ).",
  reloadCard: "Tải lại thông tin thẻ",
  outdated: "Thẻ vừa được thay đổi ở nơi khác. Tải lại để làm việc trên bản mới nhất.",
  saved: "Đã lưu thay đổi.",
  saveFailed: "Chưa lưu được. Bản nháp vẫn còn trên trang này; kiểm tra mạng rồi bấm lưu lại.",
  saving: "Đang lưu…",
  save: "Lưu thay đổi",
  consentRequired: "Hãy đánh dấu đồng ý công khai trước khi lưu.",
  suspendedSave: "Thẻ đang tạm khóa nên chưa thể lưu thay đổi.",
} as const;

export const STATUS_LABEL: Record<CardStatus, string> = {
  UNCLAIMED: "Chưa kích hoạt",
  ACTIVE: "Đang hoạt động",
  LOST: "Đang báo mất",
};

/** "khoảng N phút" for a Retry-After in seconds, rounded up, at least one minute. */
export function rateLimitText(retryAfter: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfter / 60));
  return `Đã thử quá nhiều lần. Vì an toàn, hãy thử lại sau khoảng ${minutes} phút.`;
}

/** Text for failures that are not tied to one field. */
export function failureText(failure: ApiFailure): string {
  switch (failure.kind) {
    case "INVALID_CREDENTIALS":
      return COPY.wrongCredentials;
    case "SESSION_REQUIRED":
      return COPY.expired;
    case "RATE_LIMITED":
      return rateLimitText(failure.retryAfter);
    case "REVISION_CONFLICT":
      return COPY.conflict;
    case "SUSPENDED":
      return COPY.suspendedSave;
    case "CONSENT_REQUIRED":
      return COPY.consentRequired;
    case "UNAVAILABLE":
      return COPY.unavailable;
    case "NETWORK":
      return COPY.network;
    default:
      return COPY.unexpected;
  }
}


export const DESTINATION_PROBLEM: Record<DestinationProblem, string> = {
  EMPTY: "Nhập địa chỉ bắt đầu bằng https://",
  TOO_LONG: "Địa chỉ dài quá 2.048 ký tự.",
  CONTROL_CHARACTERS: "Địa chỉ chứa khoảng trắng hoặc ký tự ẩn. Hãy dán lại địa chỉ gốc.",
  MALFORMED: "Địa chỉ chưa đúng dạng. Hãy dùng địa chỉ đầy đủ, bắt đầu bằng https://",
  NOT_HTTPS: "Chỉ nhận địa chỉ bảo mật bắt đầu bằng https://",
  CREDENTIALS: "Địa chỉ không được chứa tên đăng nhập hoặc mật khẩu.",
  PORT: "Địa chỉ không được dùng cổng riêng (phần “:số” sau tên miền).",
  IP_ADDRESS: "Hãy dùng tên miền thay cho địa chỉ IP.",
  LOCAL_HOST: "Địa chỉ nội bộ hoặc dành cho thử nghiệm không mở được từ điện thoại người khác.",
  INVALID_HOST: "Tên miền chưa hợp lệ.",
  OWN_DOMAIN: "Thẻ không thể chuyển về chính trang VagaLab.",
};

export function expiryText(expiresAt: number): string {
  const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(new Date(expiresAt * 1000));
  return `Phiên tự kết thúc lúc ${time}.`;
}
