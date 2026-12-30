// Keep the source menu visible when the player is near a viewport edge.
export function getSourceMenuPosition(rect, width, height) {
  const gap = 6;
  const spaceBelow = Math.max(0, height - rect.bottom - gap - 12);
  const spaceAbove = Math.max(0, rect.top - gap - 12);
  const above = spaceBelow < 160 && spaceAbove > spaceBelow;
  const maxHeight = Math.min(420, height * 0.65, above ? spaceAbove : spaceBelow);
  return {
    left: Math.max(8, Math.min(rect.left, width - 246)),
    maxHeight,
    ...(above ? { bottom: height - rect.top + gap } : { top: rect.bottom + gap }),
  };
}
