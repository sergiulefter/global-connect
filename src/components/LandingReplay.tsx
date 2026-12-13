import { motion } from "motion/react";
import { ArrowUp } from "lucide-react";
import { memo, useMemo } from "react";
import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import snapshot from "@/app/landing-snapshot.json";
import { FilterChip } from "./FilterChip";
import { chipsFor } from "./query-chips";
import { answer, EASE, meta } from "./landing-story";

export const ComposerReplay = memo(function ComposerReplay({ t, names, lang, typed, chips }: { t: Translate; names: Names; lang: "ro" | "en"; typed: number; chips: number }) {
  const question = snapshot.question[lang];
  const shown = question.slice(0, Math.round(typed * question.length));
  const list = useMemo(() => chipsFor(answer.query, meta, names, t), [names, t]);
  return (
    <div className="glass w-full max-w-2xl rounded-composer p-2">
      <div className="flex items-center gap-3 pl-3">
        <p className="min-h-11 flex-1 py-2.5 text-md">
          {shown}
          {typed < 1 && <span aria-hidden className="ml-0.5 inline-block h-5 w-px translate-y-1 animate-pulse bg-text" />}
          {!shown && <span className="text-text-subtle">{t("ask.homePlaceholder")}</span>}
        </p>
        <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-200 ${typed >= 1 ? "bg-text text-text-on-light" : "bg-raised text-text-subtle"}`}>
          <ArrowUp className="size-4" />
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5 overflow-hidden px-1 transition-[max-height,padding] duration-300" style={{ maxHeight: chips > 0 ? 120 : 0, paddingTop: chips > 0 ? 8 : 0 }}>
        {list.map((c, i) => (
          <motion.span key={c.field} initial={false} animate={{ opacity: chips * list.length > i ? 1 : 0, y: chips * list.length > i ? 0 : 6 }} transition={{ duration: 0.24, ease: EASE }}>
            <FilterChip label={c.label} value={c.value} removeLabel="" />
          </motion.span>
        ))}
      </div>
    </div>
  );
});
