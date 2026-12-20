import type { DocSection } from "@/content/docs";
import { docStatusLabel } from "@/content/localized";
import { type Locale, translator } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DocIllustrationView } from "./illustrations";

/** One guide section: index and status, title, lead, numbered steps, notes and an illustration. */
export function DocSectionView({ section, locale }: { section: DocSection; locale: Locale }) {
  const t = translator(locale);
  const headingId = `${section.id}-title`;
  const planned = section.status === "planned";
  return (
    <section
      id={section.id}
      aria-labelledby={headingId}
      data-doc-section={section.id}
      className="border-b border-border-subtle py-12 last:border-b-0 md:py-16"
    >
      <div className={cn(section.illustration && "md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,300px)] md:gap-10 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-14")}>
        <div className="min-w-0">
          <p className="mono-label flex flex-wrap items-center gap-x-3 gap-y-1 text-text-secondary">
            <span className="text-accent-gold">{section.index}</span>
            <span aria-hidden="true" className="h-px w-6 bg-border-subtle" />
            <span data-doc-status={section.status} className={planned ? "text-text-secondary" : "text-text-primary"}>
              {docStatusLabel(locale)[section.status]}
            </span>
          </p>
          <h2 id={headingId} className="mt-4 text-[24px] leading-[1.25] font-bold text-text-primary md:text-[28px]">
            {section.title}
          </h2>
          <p className="mt-4 max-w-[60ch] text-[16px] leading-[1.65]">{section.lead}</p>

          {section.steps ? (
            <ol className="mt-6 max-w-[62ch] border-t border-border-subtle">
              {section.steps.map((step, i) => (
                <li key={step} className="flex gap-4 border-b border-border-subtle py-3.5">
                  <span className="mono-label w-6 shrink-0 pt-[3px] text-accent-gold">{String(i + 1).padStart(2, "0")}</span>
                  <span className="text-[16px] leading-[1.6] text-text-primary">{step}</span>
                </li>
              ))}
            </ol>
          ) : null}

          {section.troubleshooting ? (
            <dl className="mt-6 border-t border-border-subtle">
              {section.troubleshooting.map((row) => (
                <div key={row.problem} className="grid gap-1 border-b border-border-subtle py-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-8">
                  <dt className="text-[16px] font-semibold text-text-primary">{row.problem}</dt>
                  <dd className="text-[15px] leading-[1.6] text-text-secondary">{row.fix}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {section.notes ? (
            <div className="mt-6 max-w-[62ch] border-l-2 border-accent-gold/60 pl-4">
              <p className="mono-label text-text-secondary">{t("Lưu ý", "Good to know")}</p>
              <ul className="mt-2 space-y-2">
                {section.notes.map((note) => (
                  <li key={note} className="text-[15px] leading-[1.6] text-text-secondary">
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        {section.illustration ? (
          <figure className="theme-dark mt-8 border border-border-subtle bg-bg-primary p-4 md:mt-2 md:self-start">
            <DocIllustrationView id={section.illustration} locale={locale} />
            <figcaption className="mono-label mt-3 border-t border-border-subtle pt-3 text-text-secondary">
              {t("Minh họa", "Illustration")} · {section.index}
            </figcaption>
          </figure>
        ) : null}
      </div>
    </section>
  );
}
