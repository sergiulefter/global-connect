import { CircleAlert, Info, TriangleAlert, CircleHelp } from "lucide-react";
import type { ReactNode } from "react";

const ICONS = { risk: TriangleAlert, unknown: CircleHelp, error: CircleAlert, info: Info };

/** Inline block with no hue; the icon says the kind. */
export function Notice({
  kind,
  children,
  compact = false,
  title,
}: {
  kind: keyof typeof ICONS;
  children: ReactNode;
  compact?: boolean;
  title?: string;
}) {
  const Icon = ICONS[kind];
  return (
    <div
      className={`flex min-w-0 gap-2 text-text-muted ${compact ? "text-xs" : "rounded-control bg-raised px-3 py-2 text-xs"}`}
      title={title}
    >
      <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
