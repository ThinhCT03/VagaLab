import type { ReactNode } from "react";

type ComposerFrameProps = {
  /** Mono header label, e.g. “Soạn lời nhắn”. */
  title: string;
  /** Right-hand mono detail, e.g. the SKU. */
  meta: string;
  children: ReactNode;
};

/** Bordered surface shared by the retail and B2B message composers. */
export function ComposerFrame({ title, meta, children }: ComposerFrameProps) {
  return (
    <div data-inquiry-composer className="border border-border-subtle bg-bg-surface">
      <div className="flex items-center justify-between gap-4 border-b border-border-subtle px-5 py-3">
        <p className="mono-label text-text-secondary">{title}</p>
        <p className="mono-label text-text-secondary">{meta}</p>
      </div>
      <div className="space-y-6 p-5 md:p-6">{children}</div>
    </div>
  );
}
