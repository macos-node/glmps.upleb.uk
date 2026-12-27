import { useLayoutEffect, useRef } from "react";

/**
 * For a popover panel anchored to its trigger's left edge: slides it left when
 * it would run off the right edge of the screen. Attach the returned ref to
 * the panel. `content` is anything whose change can alter the panel's width.
 */
export function useKeepOnScreen<T extends HTMLElement = HTMLElement>(
  open: boolean,
  content?: unknown,
) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const fit = () => {
      panel.style.left = "";
      const { left, right } = panel.getBoundingClientRect();
      const over = right - (document.documentElement.clientWidth - 16);
      const shift = Math.min(over, left - 16);
      if (shift > 0) panel.style.left = `-${shift}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open, content]);
  return ref;
}
