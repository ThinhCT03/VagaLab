import { cn } from "@/lib/utils";

export type SpecRow = { key: string; value: string };

type SpecPlateProps = {
  caption: string;
  rows: readonly SpecRow[];
  className?: string;
};

/** Mono key/value rows separated by hairlines, like a fabrication note. Not a badge cluster. */
export function SpecPlate({ caption, rows, className }: SpecPlateProps) {
  return (
    <figure className={cn("border-t border-border-subtle", className)}>
      <figcaption className="mono-label pt-3 pb-1 text-text-secondary">{caption}</figcaption>
      <dl>
        {rows.map((row) => (
          <div
            key={row.key}
            className="grid grid-cols-[minmax(7.5rem,38%)_1fr] gap-4 border-b border-border-subtle py-2.5 text-[15px]"
          >
            <dt className="mono-label self-center text-text-secondary">{row.key}</dt>
            <dd className="text-text-primary">{row.value}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
