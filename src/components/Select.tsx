"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

export interface SelectItem {
  value: string;
  label: string;
  detail?: string;
  group?: string;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/**
 * Searchable popover select, grouped by `group` (Talents, the Anchor).
 * Arrow keys move, Enter chooses, Escape closes.
 */
export function Select({
  items,
  value,
  onChange,
  label,
  placeholder,
  searchPlaceholder,
  clearLabel,
  emptyLabel,
  onClear,
  className = "",
  triggerClassName = "",
}: {
  items: SelectItem[];
  value: string | null;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  searchPlaceholder: string;
  clearLabel: string;
  emptyLabel: string;
  onClear?: () => void;
  className?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const selected = items.find((i) => i.value === value) ?? null;

  const filtered = useMemo(() => {
    const q = norm(text.trim());
    return q ? items.filter((i) => norm(i.label).includes(q) || norm(i.detail ?? "").includes(q)) : items;
  }, [items, text]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const openWith = () => {
    setText("");
    const at = filtered.findIndex((i) => i.value === value);
    setCursor(Math.max(0, at));
    setOpen(true);
  };
  const choose = (item: SelectItem) => {
    onChange(item.value);
    setOpen(false);
  };

  return (
    <div ref={root} className={`relative min-w-0 ${className}`}>
      <div className="flex min-w-0 items-center">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : openWith())}
          className={`flex h-11 min-w-0 flex-1 items-center gap-2 rounded-control bg-raised pr-2 pl-3 text-left text-xs hover:bg-line-strong lg:h-9 ${
            selected && onClear ? "rounded-r-none" : ""
          } ${triggerClassName}`}
        >
          <span className="shrink-0 text-text-subtle">{label}</span>
          <span className={`min-w-0 flex-1 truncate ${selected ? "font-medium text-text" : "text-text-muted"}`}>
            {selected?.label ?? placeholder}
          </span>
          <ChevronDown aria-hidden className="size-3.5 shrink-0 text-text-subtle" />
        </button>
        {selected && onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label={clearLabel}
            className="grid h-11 w-9 shrink-0 place-items-center rounded-r-control border-l border-line bg-raised text-text-subtle hover:bg-line-strong hover:text-text lg:h-9 lg:w-8"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="glass-strong absolute top-full left-0 z-50 mt-2 w-96 max-w-[calc(100vw-var(--spacing)*8)] overflow-hidden rounded-panel"
          >
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search aria-hidden className="size-4 shrink-0 text-text-subtle" />
              <input
                autoFocus
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setCursor(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setCursor((c) => Math.min(filtered.length - 1, c + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setCursor((c) => Math.max(0, c - 1));
                  } else if (e.key === "Enter" && filtered[cursor]) {
                    e.preventDefault();
                    choose(filtered[cursor]);
                  } else if (e.key === "Escape") {
                    e.stopPropagation();
                    setOpen(false);
                  }
                }}
                role="combobox"
                aria-controls={`${id}-list`}
                aria-expanded
                aria-activedescendant={filtered[cursor] ? `${id}-${cursor}` : undefined}
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                className="h-11 min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-text-subtle max-md:text-md"
              />
            </div>
            <div ref={listRef} id={`${id}-list`} role="listbox" className="scrollbar-quiet max-h-96 overflow-y-auto p-1 max-md:max-h-[45dvh]">
              {filtered.length === 0 && <p className="px-3 py-4 text-xs text-text-muted">{emptyLabel}</p>}
              {filtered.map((item, i) => {
                const header = item.group && item.group !== filtered[i - 1]?.group ? item.group : null;
                const on = item.value === value;
                return (
                  <div key={item.value}>
                    {header && <div className="px-3 pt-3 pb-1 text-xs text-text-subtle">{header}</div>}
                    <div
                      id={`${id}-${i}`}
                      data-index={i}
                      role="option"
                      aria-selected={on}
                      onPointerMove={() => setCursor(i)}
                      onClick={() => choose(item)}
                      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 text-base md:min-h-10 ${
                        i === cursor ? "bg-raised text-text" : "text-text-muted"
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {item.detail && <span className="shrink-0 text-xs text-text-subtle">{item.detail}</span>}
                      <Check aria-hidden className={`size-3.5 shrink-0 ${on ? "opacity-100" : "opacity-0"}`} />
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
