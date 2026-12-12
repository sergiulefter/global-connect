"use client";

import { Check, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect } from "react";

export interface ToastMessage {
  /** A new id shows the toast again, even with the same text. */
  id: number;
  text: string;
  icon: "check" | "x";
}

const ICONS = { check: Check, x: X };
const SHOWN_MS = 4000;

/** Glass, bottom centre, 4 s (design-system.md): "Proposal sent", "Approved", "Rejected". */
export function Toast({
  message,
  onDone,
}: {
  message: ToastMessage | null;
  onDone: () => void;
}) {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDone, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  const Icon = message ? ICONS[message.icon] : null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
    >
      <AnimatePresence>
        {message && Icon && (
          <motion.div
            key={message.id}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="glass-strong flex h-11 items-center gap-3 rounded-panel pr-4 pl-3 text-base"
          >
            <Icon
              aria-hidden
              className="size-4 text-text-muted"
              strokeWidth={2}
            />
            {message.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
