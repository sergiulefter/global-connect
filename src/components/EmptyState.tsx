import type { ReactNode } from "react";

/** One sentence and at most one button. */
export function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 py-8">
      <p className="text-base text-text-muted">{text}</p>
      {action}
    </div>
  );
}
