import { motion, useReducedMotion } from "motion/react";
import type { Answer } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { ReactNode } from "react";
import type { Labels } from "./condition-labels";
import { answerText } from "@/i18n/cardText";
import { OpportunityRow } from "./OpportunityCard";
import { previewCount } from "./conversation-state";
import { ResultToggle, type ResultDisplay } from "./ResultToggle";

export function RankedCards({ data, labels, display, open, current }: {
  data: Answer; labels: Labels; display: ResultDisplay; open: (id: string) => void;
  current?: {
    active?: string; pinned: string | null; hover: (id: string | null) => void;
    actions: (card: Opportunity) => ReactNode;
  };
}) {
  const reduce = useReducedMotion() || !current;
  const { opportunities: list } = data;
  const visible = display.expanded ? list : list.slice(0, previewCount);
  const text = answerText(list, data.query, labels);
  return <>
    {text.shared.map((line) => <p key={line} className="answer-text mt-1 text-xs text-text-muted">{line}</p>)}
    {/* Keep the last Opportunity active across the gaps between grid cells. */}
    <motion.ol onPointerLeave={() => current?.hover(null)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) current?.hover(null);
      }}
      className="answer-grid mt-4" initial={reduce ? false : "hidden"} animate="shown"
      variants={{ shown: { transition: { staggerChildren: reduce ? 0 : 0.04, delayChildren: reduce ? 0 : 0.12 } } }}>
      {visible.map((o, i) => (
        <motion.li key={o.id} id={current ? "result-" + i : undefined}
          onPointerEnter={() => current?.hover(o.id)}
          onFocus={() => current?.hover(o.id)}
          variants={{
            hidden: reduce ? { opacity: 1 } : { opacity: 0, y: 8 },
            shown: { opacity: 1, y: 0, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
          }}>
          <div data-flow={o.id} className="h-full">
            <OpportunityRow
              {...labels}
              o={o}
              {...text.cards[i]}
              active={current?.active === o.id}
              pinned={current?.pinned === o.id}
              actions={current?.actions(o)}
              onOpen={open}
            />
          </div>
        </motion.li>
      ))}
    </motion.ol>
    <ResultToggle t={labels.t} count={list.length} {...display} />
  </>;
}
