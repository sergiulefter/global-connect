import { motion, useReducedMotion } from "motion/react";
import type { Answer } from "@/shared/api";
import { fixedIdea } from "@/shared/query";
import type { Opportunity } from "@/shared/opportunity";
import type { ReactNode } from "react";
import type { Labels } from "./condition-labels";
import { FirstCard, OpportunityRow } from "./OpportunityCard";
import { peopleView } from "./people-view";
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
  const ranked = peopleView(query) !== "filtered" && !fixedIdea(query);
  const visible = display.expanded ? list : list.slice(0, previewCount);
  return <>
    <motion.ol className="mt-5 flex flex-col gap-1" initial={reduce ? false : "hidden"} animate="shown"
      variants={{ shown: { transition: { staggerChildren: reduce ? 0 : 0.04, delayChildren: reduce ? 0 : 0.12 } } }}>
      {visible.map((o, i) => {
        const props = {
          ...labels, o, list, positions: query.positions, rules: query.groupConditions,
          active: current?.active === o.id, pinned: current?.pinned === o.id,
          onHover: current?.hover ?? (() => {}), onOpen: open,
        };
        return <motion.li key={o.id} id={current ? "result-" + i : undefined}
          className={i === 0 && ranked ? "mb-2" : ""}
          variants={{
            hidden: reduce ? { opacity: 1 } : { opacity: 0, y: 8 },
            shown: { opacity: 1, y: 0, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
          }}>
          {i === 0 && ranked && current
            ? <FirstCard {...props} countKey={JSON.stringify(query)} />
            : <OpportunityRow {...props} rank={ranked ? i + 1 : undefined} />}
          {current?.actions(o)}
        </motion.li>;
      })}
    </motion.ol>
    <ResultToggle t={labels.t} count={list.length} {...display} />
  </>;
}
