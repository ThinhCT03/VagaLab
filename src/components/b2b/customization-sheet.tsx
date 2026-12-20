import type { CustomStatus } from "@/content/b2b";
import { b2bContent } from "@/content/localized";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ORDER: readonly CustomStatus[] = ["design", "proposed", "later"];

function StatusMark({ status }: { status: CustomStatus }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full",
        status === "design" && "bg-accent-gold",
        status === "proposed" && "border border-dashed border-accent-gold",
        status === "later" && "border border-text-secondary",
      )}
    />
  );
}

/**
 * Customisation as a fabrication note in three columns of certainty: what the Gen 1 design already
 * includes, what is proposed and needs samples, and the later software service.
 */
export function CustomizationSheet({ locale }: { locale: Locale }) {
  const { customization, statusLabel } = b2bContent(locale);
  return (
    <div className="mt-12 grid border-t border-border-subtle md:mt-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)_minmax(0,3fr)]">
      {ORDER.map((status, col) => (
        <section
          key={status}
          aria-labelledby={`custom-${status}`}
          data-custom-status={status}
          className={cn("border-border-subtle py-8 lg:px-8 lg:py-10", col > 0 && "border-t lg:border-t-0 lg:border-l", col === 0 && "lg:pl-0")}
        >
          <h3 id={`custom-${status}`} className="mono-label flex items-center gap-2.5 text-text-primary">
            <StatusMark status={status} />
            {statusLabel[status]}
          </h3>
          <ul className="mt-5">
            {customization.filter((o) => o.status === status).map((o) => (
              <li key={o.title} className="border-t border-border-subtle/70 py-4 first:border-t-0 first:pt-1">
                <p className={cn("text-[17px] font-semibold", status === "later" ? "text-text-secondary" : "text-text-primary")}>{o.title}</p>
                <p className="mt-1.5 text-[15px] leading-[1.6] text-text-secondary">{o.body}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
