import type { ReactNode } from "react";

/** Small label: status, AI label, Talent type, External, Fits. */
export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5 shrink-0 items-center rounded-control border border-line-strong px-2 text-xs text-text-muted">
      {children}
    </span>
  );
}
