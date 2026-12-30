import { visibleRatio } from "./carouselLayout";

const sections = new Map();
let root = null;
let frame = null;
let observer = null;
let motion = null;

function update() {
  frame = null;
  let best = null;
  let bestRatio = 0.1;
  if (!document.hidden && !motion?.matches) {
    const bounds = root?.getBoundingClientRect();
    const top = bounds?.top ?? 0;
    const bottom = bounds?.bottom ?? window.innerHeight;
    for (const element of sections.keys()) {
      const ratio = visibleRatio(element.getBoundingClientRect(), top, bottom);
      if (ratio > bestRatio) {
        best = element;
        bestRatio = ratio;
      }
    }
  }
  for (const [element, entry] of sections) {
    const focused = element === best;
    if (entry.focused !== focused) {
      entry.focused = focused;
      entry.onChange(focused);
    }
  }
}

function schedule() {
  if (frame === null) frame = requestAnimationFrame(update);
}

function connect() {
  root = document.querySelector(".main");
  motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  (root || window).addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  document.addEventListener("visibilitychange", schedule);
  motion.addEventListener("change", schedule);
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(schedule);
    if (root) observer.observe(root);
  }
}

function disconnect() {
  (root || window).removeEventListener("scroll", schedule);
  window.removeEventListener("resize", schedule);
  document.removeEventListener("visibilitychange", schedule);
  motion?.removeEventListener("change", schedule);
  observer?.disconnect();
  if (frame !== null) cancelAnimationFrame(frame);
  root = frame = observer = motion = null;
}

export function registerCarouselFocus(element, onChange) {
  if (!sections.size) connect();
  sections.set(element, { onChange, focused: false });
  observer?.observe(element);
  schedule();
  return () => {
    observer?.unobserve(element);
    sections.delete(element);
    if (sections.size) schedule();
    else disconnect();
  };
}
