import type { FaqGroup } from "@/content/faq";
import { faqGroups } from "@/content/localized";
import { type Locale, translator } from "@/lib/i18n";
import { SECTION_IDS } from "@/lib/navigation";
import { Section } from "@/components/ui/section";

/** Running Q01–Q10 numbers across groups. */
const numbered = (groups: readonly FaqGroup[]) =>
  groups.map((group, g) => {
    const offset = groups.slice(0, g).reduce((sum, previous) => sum + previous.items.length, 0);
    return {
      ...group,
      items: group.items.map((item, i) => ({ ...item, number: `Q${String(offset + i + 1).padStart(2, "0")}` })),
    };
  });

/**
 * Static FAQ built on native <details>/<summary>: keyboard and screen-reader support come from
 * the platform and it works without JavaScript. Open/close animates through ::details-content
 * where the browser supports it (globals.css) and is instant elsewhere.
 */
export function FaqSection({ locale }: { locale: Locale }) {
  const t = translator(locale);
  return (
    <Section id={SECTION_IDS.faq} index="04" label={t("Hỏi đáp", "FAQ")} title={t("Bạn hỏi, VagaLab trả lời.", "You ask, VagaLab answers.")}>
      <p className="mt-6 max-w-2xl text-[17px]">
        {t(
          "Câu trả lời dựa trên những gì đã xác định cho mẫu thử. Những gì cần đo trên mẫu thật được ghi rõ là chưa công bố.",
          "The answers are based on what is settled for the prototype. Anything that has to be measured on real samples is marked as not published yet.",
        )}
      </p>
      <div className="mt-10 border-t border-border-subtle md:mt-12">
        {numbered(faqGroups(locale)).map((group) => (
          <div
            key={group.id}
            data-faq-group={group.id}
            className="grid gap-x-10 border-b border-border-subtle py-6 md:grid-cols-[200px_minmax(0,1fr)] md:py-8 lg:grid-cols-[260px_minmax(0,1fr)]"
          >
            <h3 id={`faq-${group.id}`} className="mono-label pb-2 text-text-secondary md:pt-[15px] md:pb-0">
              {group.title}
            </h3>
            <ul aria-labelledby={`faq-${group.id}`} className="divide-y divide-border-subtle/70">
              {group.items.map((item) => (
                  <li key={item.id}>
                    <details className="faq-item group" data-faq-item={item.id}>
                      <summary
                        className="flex min-h-14 cursor-pointer list-none items-start gap-4 rounded-sm py-3.5 text-text-primary outline-accent-gold transition-colors hover:text-accent-gold-hover focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden"
                      >
                        <span className="mono-label w-8 shrink-0 pt-[5px] text-text-secondary transition-colors group-open:text-accent-gold">
                          {item.number}
                        </span>
                        <span className="min-w-0 flex-1 text-[17px] leading-[1.45] font-semibold md:text-[18px]">
                          {item.question}
                        </span>
                        <PlusMinus />
                      </summary>
                      <div className="pr-1 pb-6 pl-12 md:pr-10 text-[16px] leading-[1.65] text-text-secondary">
                        {item.answer.map((paragraph) => (
                          <p key={paragraph} className="mt-3 first:mt-0">
                            {paragraph}
                          </p>
                        ))}
                      </div>
                    </details>
                  </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Gold plus that collapses its vertical stroke into a minus when the item is open. */
function PlusMinus() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="mt-[5px] size-4 shrink-0 text-accent-gold"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M2 8h12" />
      <path d="M8 2v12" className="origin-center transition-transform duration-200 ease-out group-open:scale-y-0" />
    </svg>
  );
}
