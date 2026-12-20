import type { DestinationCheck } from "@shared/destination-url";
import { useT } from "@/components/i18n/locale-provider";
import { TextField } from "./text-field";

type RedirectFieldsProps = {
  draft: string;
  error: string | undefined;
  disabled: boolean;
  onChange: (draft: string) => void;
};

/** The one HTTPS address a redirect card opens. */
export function RedirectFields({ draft, error, disabled, onChange }: RedirectFieldsProps) {
  const t = useT();
  return (
    <TextField
      label={t("Địa chỉ đích", "Destination address")}
      name="targetUrl"
      type="url"
      autoComplete="url"
      hint={t(
        "Địa chỉ đầy đủ bắt đầu bằng https://, ví dụ trang hồ sơ hoặc trang web của bạn.",
        "A full address that starts with https://, such as your profile or website.",
      )}
      value={draft}
      error={error}
      disabled={disabled}
      onChange={onChange}
    />
  );
}

type RedirectPreviewProps = {
  check: DestinationCheck;
  /** The address currently stored, to say when nothing would change. */
  stored: string | null;
};

/** The canonical URL and host the Worker will store. */
export function RedirectPreview({ check, stored }: RedirectPreviewProps) {
  const t = useT();
  return (
      <div
        className="rounded-[10px] border border-border-subtle bg-bg-primary px-5 py-4"
        aria-live="polite"
        data-testid="destination-preview"
      >
        <p className="text-[14px] font-semibold">{t("Xem trước", "Preview")}</p>
        {check.ok ? (
          <>
            <p className="mt-2 text-[15px]">
              {t("Người mở thẻ sẽ được chuyển tới", "People who open the card will be sent to")}{" "}
              <span className="font-mono font-semibold text-text-primary" data-testid="preview-host">
                {check.host}
              </span>
            </p>
            <p className="mt-1 font-mono text-[13px] break-all text-text-mono" data-testid="preview-url">
              {check.url}
            </p>
            {check.url === stored ? <p className="mt-2 text-[14px]">{t("Đây là địa chỉ đang dùng.", "This is the address in use now.")}</p> : null}
            <p className="mt-2 text-[13px]">
              {t(
                "Kiểm tra kỹ tên miền. VagaLab chỉ kiểm tra dạng địa chỉ, không bảo đảm trang đích an toàn.",
                "Check the domain carefully. VagaLab only checks the form of the address and does not guarantee the page is safe.",
              )}
            </p>
          </>
        ) : (
          <p className="mt-2 text-[15px]">{t("Nhập địa chỉ để xem trước nơi thẻ sẽ mở.", "Enter an address to preview what the card will open.")}</p>
        )}
      </div>
  );
}
