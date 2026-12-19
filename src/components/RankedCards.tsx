import { motion, useReducedMotion } from "motion/react";
import type { Answer } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { ReactNode } from "react";
import type { Labels } from "./condition-labels";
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
  const { query, opportunities: list } = data;
  const visible = display.expanded ? list : list.slice(0, previewCount);
  return <>
    <motion.ol className="mt-2 flex flex-col gap-1" initial={reduce ? false : "hidden"} animate="shown"
      variants={{ shown: { transition: { staggerChildren: reduce ? 0 : 0.04, delayChildren: reduce ? 0 : 0.12 } } }}>
      {visible.map((o, i) => (
        <motion.li key={o.id} id={current ? "result-" + i : undefined}
          variants={{
            hidden: reduce ? { opacity: 1 } : { opacity: 0, y: 8 },
            shown: { opacity: 1, y: 0, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
          }}>
          <OpportunityRow
            {...labels}
            o={o}
            positions={query.positions}
            rules={query.groupConditions}
            active={current?.active === o.id}
            pinned={current?.pinned === o.id}
            onHover={current?.hover ?? (() => {})}
            onOpen={open}
          />
          {current?.actions(o)}
        </motion.li>
      ))}
    </motion.ol>
    <ResultToggle t={labels.t} count={list.length} {...display} />
  </>;
}
