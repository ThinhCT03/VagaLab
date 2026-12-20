import type { TextProblem } from "@shared/bio";
import type { CardStatus } from "@shared/card-state";
import type { DestinationProblem } from "@shared/destination-url";
import type { Locale } from "../../lib/i18n";
import type { ApiFailure } from "./portal-api";

/** Copy for the owner portal, Vietnamese first. Failure text stays generic: it never says whether a card exists. */
const COPY_VI = {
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
  plannedFeatures: "Mã chuyển khoản VietQR chưa dùng được: cần kiểm tra với ứng dụng của các ngân hàng trước khi mở.",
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
  replaceRequired: "Hãy xác nhận thay thế nội dung hiện tại trước khi lưu.",
  lostOn: "Đã bật báo mất. Đường dẫn thẻ giờ chỉ hiện thông tin liên hệ của bạn.",
  lostOff: "Đã tắt báo mất. Nội dung trước đó đã hoạt động lại; số điện thoại và lời nhắn đã được xóa.",
  lostConfirm: "Hãy đánh dấu đồng ý công khai số điện thoại trước khi bật.",
  lostFailed: "Chưa lưu được thông tin báo mất. Kiểm tra mạng rồi thử lại.",
  invalidPhone: "Số chưa hợp lệ. Nhập số như 0912 345 678 hoặc +84 912 345 678.",
} as const;

type Copy = Record<keyof typeof COPY_VI, string>;

const COPY_EN: Copy = {
  checking: "Checking your session…",
  signInTitle: "Unlock your card",
  signInLead: "Enter the ID printed on the card and the 6-digit PIN from the activation envelope. The PIN is never stored in the browser.",
  cardIdLabel: "Card ID",
  cardIdHint: "6 characters. The digits 0 and 1 and the letters I and O are never used.",
  pinLabel: "PIN",
  pinHint: "6 digits. Keep any leading zero.",
  submit: "Unlock card settings",
  submitting: "Unlocking…",
  showPin: "Show PIN",
  hidePin: "Hide PIN",
  logout: "Sign out",
  loggingOut: "Signing out…",
  retry: "Try again",
  invalidCardId: "A card ID is exactly 6 letters and digits, without 0, 1, I or O.",
  invalidPin: "A PIN is exactly 6 digits.",
  wrongCredentials: "The card ID or PIN is not correct. Check the activation envelope.",
  unavailable: "Card management is temporarily unavailable. Please try again in a few minutes.",
  network: "Could not reach the server. Check your connection and try again.",
  unexpected: "Something unexpected went wrong. Please reload the page and try again.",
  signedOut: "You are signed out.",
  expired: "Your session has ended. Enter the card ID and PIN again.",
  logoutFailed: "Could not sign out because the server was not reachable. Try again, or close the browser on a shared computer.",
  pinChanged: "PIN changed. Every session of this card has ended; sign in with the new PIN.",
  signedInLabel: "Signed in",
  plannedFeatures: "VietQR transfer codes are not available yet: they must first be tested with the banks' apps.",
  suspended:
    "This card is suspended for review: its link does not open for now and changes cannot be saved. You can still change the PIN, erase the data and sign out.",
  setupIntro: "This card is not activated yet. Sign in with the ID and PIN from the envelope to choose what it opens.",
  wiped: "Card data erased. The card is back to its unactivated state and every session is signed out. The current PIN still works.",
  changePinTitle: "Change PIN",
  changePinLead: "Every device signed in to this card will be signed out. The old PIN cannot be recovered.",
  currentPinLabel: "Current PIN",
  newPinLabel: "New PIN",
  confirmPinLabel: "Repeat the new PIN",
  changePinSubmit: "Change PIN",
  changingPin: "Changing PIN…",
  wrongCurrentPin: "The current PIN is not correct.",
  samePin: "The new PIN must differ from the current one.",
  confirmMismatch: "The two new PINs do not match.",
  conflict: "The card was just changed elsewhere. Its details have been reloaded; please try again.",
  saveConflict: "The card was changed in another session, so your changes were not saved. Reload to see the latest version (your draft will be discarded).",
  reloadCard: "Reload card details",
  outdated: "The card was just changed elsewhere. Reload to work on the latest version.",
  saved: "Changes saved.",
  saveFailed: "Not saved yet. Your draft is still on this page; check your connection and save again.",
  saving: "Saving…",
  save: "Save changes",
  consentRequired: "Tick the box to agree to publish before saving.",
  suspendedSave: "The card is suspended, so changes cannot be saved.",
  replaceRequired: "Confirm that the current content will be replaced before saving.",
  lostOn: "Lost mode is on. The card link now shows only your contact details.",
  lostOff: "Lost mode is off. The earlier content is live again; the phone number and note have been deleted.",
  lostConfirm: "Tick the box to agree to publish the phone number before turning this on.",
  lostFailed: "The lost-card details were not saved. Check your connection and try again.",
  invalidPhone: "This number is not valid. Enter it like 0912 345 678 or +84 912 345 678.",
};

const DESTINATION_PROBLEM_VI: Record<DestinationProblem, string> = {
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

const DESTINATION_PROBLEM_EN: Record<DestinationProblem, string> = {
  EMPTY: "Enter an address that starts with https://",
  TOO_LONG: "The address is longer than 2,048 characters.",
  CONTROL_CHARACTERS: "The address contains spaces or hidden characters. Paste the original address again.",
  MALFORMED: "The address is not in the right form. Use a full address that starts with https://",
  NOT_HTTPS: "Only secure addresses that start with https:// are accepted",
  CREDENTIALS: "The address must not contain a user name or password.",
  PORT: "The address must not use a custom port (the “:number” after the domain).",
  IP_ADDRESS: "Use a domain name instead of an IP address.",
  LOCAL_HOST: "Internal or test addresses do not open on other people's phones.",
  INVALID_HOST: "The domain name is not valid.",
  OWN_DOMAIN: "A card cannot lead back to VagaLab itself.",
};

const VI = {
  COPY: COPY_VI as Copy,
  STATUS_LABEL: { UNCLAIMED: "Chưa kích hoạt", ACTIVE: "Đang hoạt động", LOST: "Đang báo mất" } satisfies Record<CardStatus, string>,
  DESTINATION_PROBLEM: DESTINATION_PROBLEM_VI,
  TEXT_PROBLEM: {
    REQUIRED: "Không được để trống.",
    TOO_LONG: "Nội dung dài quá giới hạn.",
    FORBIDDEN_CHARACTERS: "Nội dung chứa ký tự ẩn. Hãy gõ lại thay vì dán.",
  } satisfies Record<TextProblem, string>,
  tooMany: (minutes: number) => `Đã thử quá nhiều lần. Vì an toàn, hãy thử lại sau khoảng ${minutes} phút.`,
  expires: (time: string) => `Phiên tự kết thúc lúc ${time}.`,
  dateLocale: "vi-VN",
};

const EN: typeof VI = {
  COPY: COPY_EN,
  STATUS_LABEL: { UNCLAIMED: "Not activated", ACTIVE: "Active", LOST: "Reported lost" },
  DESTINATION_PROBLEM: DESTINATION_PROBLEM_EN,
  TEXT_PROBLEM: {
    REQUIRED: "This cannot be empty.",
    TOO_LONG: "This is over the length limit.",
    FORBIDDEN_CHARACTERS: "This contains hidden characters. Type it instead of pasting.",
  },
  tooMany: (minutes) => `Too many attempts. For safety, try again in about ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
  expires: (time) => `The session ends at ${time}.`,
  dateLocale: "en-GB",
};

function build({ tooMany, expires, dateLocale, ...text }: typeof VI) {
  const { COPY } = text;
  /** About N minutes for a Retry-After in seconds, rounded up, at least one minute. */
  const rateLimitText = (retryAfter: number): string => tooMany(Math.max(1, Math.ceil(retryAfter / 60)));
  /** Text for failures that are not tied to one field. */
  const failureText = (failure: ApiFailure): string => {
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
  };
  const expiryText = (expiresAt: number): string =>
    expires(new Intl.DateTimeFormat(dateLocale, { hour: "2-digit", minute: "2-digit" }).format(new Date(expiresAt * 1000)));
  return { ...text, dateLocale, rateLimitText, failureText, expiryText };
}

export type PortalMessages = ReturnType<typeof build>;

const MESSAGES: Record<Locale, PortalMessages> = { vi: build(VI), en: build(EN) };

/** One stable object per language, so its members are safe in hook dependencies. */
export function portalMessages(locale: Locale): PortalMessages {
  return MESSAGES[locale];
}
