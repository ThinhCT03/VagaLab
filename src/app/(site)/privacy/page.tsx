import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { PageHero } from "@/components/ui/page-hero";
import { PendingField } from "@/components/ui/pending-field";
import { Toc } from "@/components/ui/toc";
import { PRIVACY_DRAFT, PRIVACY_SCOPE_LABEL, PRIVACY_SECTIONS, type PrivacyBlock, type PrivacyScope } from "@/content/privacy";
import { pageMetadata } from "@/lib/metadata";
import { cn } from "@/lib/utils";

export const metadata: Metadata = pageMetadata({
  title: "Quyền riêng tư (bản nháp)",
  description:
    "Bản nháp chính sách quyền riêng tư của VagaLab: dữ liệu website đang xử lý, các bản minh họa chạy trên trình duyệt và cách nền tảng thẻ NFC dự kiến xử lý hồ sơ, PIN, VietQR và chế độ báo mất.",
});

const TOC = PRIVACY_SECTIONS.map((s) => ({ id: s.id, index: s.index, label: s.short }));

function ScopeTag({ scope }: { scope: PrivacyScope }) {
  return (
    <span
      data-privacy-scope={scope}
      className={cn(
        "mono-label inline-flex items-center gap-2",
        scope === "current" ? "text-accent-gold" : "text-text-secondary",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          scope === "current" && "bg-accent-gold",
          scope === "planned" && "border border-text-secondary",
          scope === "pending" && "border border-dashed border-accent-gold",
        )}
      />
      {PRIVACY_SCOPE_LABEL[scope]}
    </span>
  );
}

function Block({ block }: { block: PrivacyBlock }) {
  switch (block.kind) {
    case "p":
      return <p>{block.text}</p>;
    case "list":
      return (
        <ul className="space-y-2.5">
          {block.items.map((item) => (
            <li key={item} className="relative pl-5">
              <span aria-hidden="true" className="absolute top-[0.72em] left-0 h-px w-2.5 bg-accent-gold/70" />
              {item}
            </li>
          ))}
        </ul>
      );
    case "pending":
      return (
        <ul className="flex flex-col items-start gap-2">
          {block.items.map((item) => (
            <li key={item}>
              <PendingField label={item} />
            </li>
          ))}
        </ul>
      );
    case "links":
      return (
        <ul className="border-y border-border-subtle">
          {block.items.map((ref) => (
            <li key={ref.href} className="border-t border-border-subtle py-3 first:border-t-0">
              <a
                href={ref.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center font-semibold text-text-primary underline decoration-accent-gold/50 underline-offset-4 hover:decoration-accent-gold"
              >
                {ref.label}
                <span className="sr-only"> (mở trang chính phủ trong tab mới)</span>
              </a>
              <p className="text-[15px] text-text-secondary">{ref.note}</p>
            </li>
          ))}
        </ul>
      );
  }
}

export default function PrivacyPage() {
  return (
    <main id="main">
      <PageHero
        route="/privacy"
        label="Quyền riêng tư"
        title="Dữ liệu của bạn, nói rõ từng phần."
        lead={
          <p>
            Trang này mô tả website đang xử lý gì, các bản minh họa giữ dữ liệu ở đâu và nền tảng thẻ NFC dự kiến xử lý hồ sơ,
            PIN và thông tin liên hệ như thế nào.
          </p>
        }
      />

      <Container className="pt-10 pb-20 md:pt-14 md:pb-28">
        <div
          role="note"
          data-testid="privacy-draft"
          className="max-w-[68ch] border-l-2 border-accent-gold bg-accent-gold-muted px-5 py-4 lg:ml-[calc(200px+4rem)]"
        >
          <p className="mono-label text-accent-gold">
            {PRIVACY_DRAFT.status} · chưa phải chính sách chính thức · ngày soạn {PRIVACY_DRAFT.date}
          </p>
          <p className="mt-2 text-[15px] leading-[1.65] text-text-primary">{PRIVACY_DRAFT.notice}</p>
        </div>

        <div className="mt-10 lg:mt-14 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-16">
          <div>
            <Toc items={TOC} variant="rail" />
            <Toc items={TOC} variant="disclosure" className="mb-10" />
          </div>
          <article className="max-w-[68ch]">
            {PRIVACY_SECTIONS.map((section) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-title`}
                data-privacy-section
                className="border-t border-border-subtle pt-8 pb-12 first:border-t-0 first:pt-0"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="mono-label text-text-secondary">{section.index}</span>
                  <ScopeTag scope={section.scope} />
                </div>
                <h2 id={`${section.id}-title`} className="mt-3 text-[22px] leading-[1.3] font-bold text-text-primary md:text-[26px]">
                  {section.title}
                </h2>
                <div className="mt-5 space-y-5 text-[16px] leading-[1.7] text-text-primary/90 md:text-[17px]">
                  {section.blocks.map((block, i) => (
                    <Block key={i} block={block} />
                  ))}
                </div>
              </section>
            ))}
          </article>
        </div>
      </Container>
    </main>
  );
}
