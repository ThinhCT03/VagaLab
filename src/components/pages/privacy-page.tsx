import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { PageHero } from "@/components/ui/page-hero";
import { PendingField } from "@/components/ui/pending-field";
import { Toc } from "@/components/ui/toc";
import { privacyContent } from "@/content/localized";
import type { PrivacyBlock, PrivacyScope } from "@/content/privacy";
import { type Locale, translator } from "@/lib/i18n";
import { pageMetadata } from "@/lib/metadata";
import { cn } from "@/lib/utils";

export function privacyMetadata(locale: Locale): Metadata {
  const t = translator(locale);
  return pageMetadata({
    locale,
    title: t("Quyền riêng tư (bản nháp)", "Privacy (draft)"),
    description: t(
      "Bản nháp chính sách quyền riêng tư của VagaLab: dữ liệu website đang xử lý, các bản minh họa chạy trên trình duyệt và cách nền tảng thẻ NFC dự kiến xử lý hồ sơ, PIN, VietQR và chế độ báo mất.",
      "Draft VagaLab privacy notice: what the website processes today, the demos that run in your browser, and how the NFC card platform is planned to handle profiles, PINs, VietQR and Lost mode.",
    ),
  });
}

function ScopeTag({ scope, label }: { scope: PrivacyScope; label: string }) {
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
      {label}
    </span>
  );
}

function Block({ block, locale }: { block: PrivacyBlock; locale: Locale }) {
  const t = translator(locale);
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
              <PendingField label={item} locale={locale} />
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
                <span className="sr-only"> {t("(mở trang chính phủ trong tab mới)", "(opens a government site in a new tab)")}</span>
              </a>
              <p className="text-[15px] text-text-secondary">{ref.note}</p>
            </li>
          ))}
        </ul>
      );
  }
}

export function PrivacyPage({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const { draft, scopeLabel, sections } = privacyContent(locale);
  const toc = sections.map((s) => ({ id: s.id, index: s.index, label: s.short }));
  return (
    <main id="main">
      <PageHero
        route="/privacy"
        label={t("Quyền riêng tư", "Privacy")}
        title={t("Dữ liệu của bạn, nói rõ từng phần.", "Your data, explained part by part.")}
        lead={
          <p>
            {t(
              "Trang này mô tả website đang xử lý gì, các bản minh họa giữ dữ liệu ở đâu và nền tảng thẻ NFC dự kiến xử lý hồ sơ, PIN và thông tin liên hệ như thế nào.",
              "This page describes what the website processes, where the demos keep their data, and how the NFC card platform is planned to handle profiles, PINs and contact details.",
            )}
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
            {draft.status} · {t("chưa phải chính sách chính thức · ngày soạn", "not the official policy · drafted")} {draft.date}
          </p>
          <p className="mt-2 text-[15px] leading-[1.65] text-text-primary">{draft.notice}</p>
        </div>

        <div className="mt-10 lg:mt-14 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-16">
          <div>
            <Toc items={toc} locale={locale} variant="rail" />
            <Toc items={toc} locale={locale} variant="disclosure" className="mb-10" />
          </div>
          <article className="max-w-[68ch]">
            {sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-title`}
                data-privacy-section
                className="border-t border-border-subtle pt-8 pb-12 first:border-t-0 first:pt-0"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="mono-label text-text-secondary">{section.index}</span>
                  <ScopeTag scope={section.scope} label={scopeLabel[section.scope]} />
                </div>
                <h2 id={`${section.id}-title`} className="mt-3 text-[22px] leading-[1.3] font-bold text-text-primary md:text-[26px]">
                  {section.title}
                </h2>
                <div className="mt-5 space-y-5 text-[16px] leading-[1.7] text-text-primary/90 md:text-[17px]">
                  {section.blocks.map((block, i) => (
                    <Block key={i} block={block} locale={locale} />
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
