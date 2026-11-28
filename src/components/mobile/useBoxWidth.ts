"use client";
import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * The width of `root`, or with `pageSelector` of the page area around it (the viewer's scroll area is wider than the capped dashboard inside it). Read before
 * the first paint and again only when it really changes. 0 until measured.
 */
export function useBoxWidth(root: RefObject<HTMLElement | null>, pageSelector?: string): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = root.current;
    const box = (pageSelector ? el?.closest<HTMLElement>(pageSelector) : null) ?? el;
    if (!box) return;
    const read = () => setWidth(Math.round(box.clientWidth));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(box);
    return () => watch.disconnect();
  }, [root, pageSelector]);
  return width;
}
