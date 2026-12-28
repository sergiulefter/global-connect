"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, type KeyboardEventHandler, type ReactNode } from "react";

export const SPRING = { type: "spring", stiffness: 260, damping: 32, mass: 0.9 } as const;

/** Right panel. Modal panels use a scrim, take focus and close on Escape. */
export function Panel({
  open,
  onClose,
  title,
  closeLabel,
  label,
  modal = true,
  belowHeader = false,
  onKeyDown,
  children,
  footer,
  lit = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  closeLabel: string;
  label?: string;
  modal?: boolean;
  belowHeader?: boolean;
  onKeyDown?: KeyboardEventHandler<HTMLElement>;
  children: ReactNode;
  footer?: ReactNode;
  lit?: boolean;
}) {
  const reduce = useReducedMotion();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || !modal) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open, modal, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className={modal ? "fixed inset-0 z-40" : "pointer-events-none fixed inset-0 z-20"}>
          {modal && <motion.div
            className="absolute inset-0 bg-scrim"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.24 }}
          />}
          <motion.aside
            role={modal ? "dialog" : "region"}
            aria-label={label}
            onKeyDown={onKeyDown}
            aria-modal={modal || undefined}
            className={`glass-strong pointer-events-auto absolute inset-y-0 right-0 flex w-full flex-col overflow-hidden md:inset-y-2 md:right-2 md:max-w-[var(--panel-max)] md:rounded-panel ${belowHeader ? "lg:top-16" : ""} ${lit ? "glow-corner" : ""}`}
            initial={reduce ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: "100%" }}
            transition={reduce ? { duration: 0 } : SPRING}
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4">
              <div className="min-w-0 flex-1">{title}</div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="grid size-11 shrink-0 place-items-center rounded-control text-text-muted hover:bg-raised hover:text-text lg:size-9"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
            <div className="scrollbar-quiet min-h-0 flex-1 overflow-y-auto px-6 pb-8">{children}</div>
            {footer && <div className="border-t border-line px-6 py-4">{footer}</div>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
