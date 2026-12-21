"use client";

import { animate, type AnimationPlaybackControls } from "motion/react";
import { Component, type ReactNode, type RefObject } from "react";
import { SPRING } from "./Panel";

type Props = {
  scroller: RefObject<HTMLElement | null>;
  /** Names the layout of the list. A new value moves the cards to their new places. */
  layout: string;
  /** The card that keeps its place on screen; by default the first visible one. */
  anchorId?: string;
  instant: boolean;
  children: ReactNode;
};
type Places = { rects: Map<HTMLElement, DOMRect>; anchor?: HTMLElement };

/**
 * Cards travelling between one and two columns (design-system.md, "Space,
 * shape, motion"). They stay mounted: every `data-flow` element is moved back
 * to where it was, then let go on the panel spring. A change midway starts
 * from the places on screen. A class, because only getSnapshotBeforeUpdate
 * can measure before the new layout reaches the page.
 */
export class CardFlow extends Component<Props> {
  private moving: AnimationPlaybackControls | null = null;

  private items() {
    return [...this.props.scroller.current?.querySelectorAll<HTMLElement>("[data-flow]") ?? []];
  }

  getSnapshotBeforeUpdate(previous: Props): Places | null {
    const list = this.props.scroller.current;
    if (!list || previous.layout === this.props.layout) return null;
    const rects = new Map(this.items().map((el) => [el, el.getBoundingClientRect()]));
    const { top, bottom } = list.getBoundingClientRect();
    const id = this.props.anchorId ?? previous.anchorId;
    const seen = [...rects].filter(([, rect]) => rect.bottom > top && rect.top < bottom);
    const anchor = seen.find(([el]) => id && el.dataset.flow === id) ?? seen.find(([, rect]) => rect.top >= top) ?? seen[0];
    return { rects, anchor: list.scrollTop > 0 || id ? anchor?.[0] : undefined };
  }

  componentDidUpdate(_: Props, __: unknown, places: Places | null) {
    const list = this.props.scroller.current;
    if (!places || !list) return;
    this.moving?.stop();
    const items = this.items().filter((el) => places.rects.has(el));
    for (const el of items) el.style.removeProperty("transform");
    const { anchor, rects } = places;
    if (anchor?.isConnected) list.scrollTop += anchor.getBoundingClientRect().top - rects.get(anchor)!.top;
    if (this.props.instant) return;
    const moves = items.flatMap((el) => {
      const from = rects.get(el)!, to = el.getBoundingClientRect();
      const x = from.left - to.left, y = from.top - to.top;
      return Math.abs(x) + Math.abs(y) > 0.5 ? [{ el, x, y }] : [];
    });
    const place = (left: number) => {
      for (const { el, x, y } of moves) el.style.transform = `translate(${x * left}px, ${y * left}px)`;
    };
    place(1);
    this.moving = animate(1, 0, {
      ...SPRING,
      onUpdate: place,
      onComplete: () => moves.forEach(({ el }) => el.style.removeProperty("transform")),
    });
  }

  componentWillUnmount() {
    this.moving?.stop();
  }

  render() {
    return this.props.children;
  }
}
