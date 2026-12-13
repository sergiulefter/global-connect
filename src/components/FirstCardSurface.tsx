"use client";

import { motion, useMotionTemplate, useReducedMotion, useSpring, useTransform } from "motion/react";
import type { PointerEvent, ReactNode } from "react";

const SPRING = { stiffness: 260, damping: 32, mass: 0.9 };

type Props = {
  pinned: boolean;
  onHover: (over: boolean) => void;
  children: ReactNode;
};

export function FirstCardSurface({ pinned, onHover, children }: Props) {
  const reduced = useReducedMotion();
  const x = useSpring(0, SPRING);
  const y = useSpring(0, SPRING);
  const hover = useSpring(0, SPRING);
  const rotateX = useTransform(y, [-1, 1], [-3, 3]);
  const rotateY = useTransform(x, [-1, 1], [4, -4]);
  const lift = useTransform(hover, [0, 1], ["0rem", "-0.2rem"]);
  const lightX = useTransform(x, [-1, 1], [0, 100]);
  const lightY = useTransform(y, [-1, 1], [0, 100]);
  const background = useMotionTemplate`radial-gradient(ellipse 65% 85% at ${lightX}% ${lightY}%, var(--color-highlight), transparent)`;

  function follow(event: PointerEvent<HTMLElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    // Measure the stationary article so the tilt cannot feed back into the pointer coordinates.
    const bounds = event.currentTarget.getBoundingClientRect();
    x.set(2 * (event.clientX - bounds.left) / bounds.width - 1);
    y.set(2 * (event.clientY - bounds.top) / bounds.height - 1);
    hover.set(1);
  }

  function leave() {
    onHover(false);
    x.set(0);
    y.set(0);
    hover.set(0);
  }

  return (
    <article
      className="perspective-distant"
      onPointerEnter={(event) => { onHover(true); follow(event); }}
      onPointerMove={follow}
      onPointerLeave={leave}
      onPointerCancel={leave}
    >
      <motion.div
        style={reduced ? undefined : { rotateX, rotateY, y: lift }}
        className={`glass-strong glow-corner relative rounded-panel p-4 transition-[border-color] duration-(--duration-fast) motion-reduce:transform-none! ${pinned ? "border-text-subtle" : ""}`}
      >
        <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-panel motion-reduce:hidden"
          style={{ background, opacity: hover }} />
        {children}
      </motion.div>
    </article>
  );
}
