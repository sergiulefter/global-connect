import { ChevronDown, ChevronUp } from "lucide-react";
import type { Translate } from "@/app/providers";
import { previewCount } from "./conversation-state";

/** `all`: the layout already shows every result, so there is nothing to toggle. */
export type ResultDisplay = { expanded: boolean; all?: boolean; change: (expanded: boolean) => void };

export function ResultToggle({ count, expanded, all, change, t }: ResultDisplay & { count: number; t: Translate }) {
  const rest = count - previewCount;
  if (all || rest <= 0) return null;
  const Icon = expanded ? ChevronUp : ChevronDown;
  return <button type="button" aria-expanded={expanded}
    className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-panel border border-line text-xs font-medium text-text-muted transition-colors hover:bg-raised hover:text-text"
    onClick={(event) => {
      const button = event.currentTarget;
      change(!expanded);
      if (expanded) requestAnimationFrame(() => button.scrollIntoView({ block: "nearest" }));
    }}>
    {expanded ? t("chat.less") : t(rest === 1 ? "chat.moreOne" : "chat.more", { n: rest })}
    <Icon className="size-4" aria-hidden />
  </button>;
}
