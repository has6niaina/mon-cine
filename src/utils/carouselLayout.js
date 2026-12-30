// Keep a buffer on either side so adjacent posters can slide into view.
export function getCarouselSlots(count, active, previous = active) {
  if (count <= 0) return [];
  const distance = (index, center) => {
    const half = Math.floor(count / 2);
    return ((index - center + half) % count + count) % count - half;
  };
  return Array.from({ length: count }, (_, index) => ({
    index,
    offset: distance(index, active),
    previousOffset: distance(index, previous),
  })).filter((slot) => Math.abs(slot.offset) <= 3);
}

export function getCarouselDots(count, active, limit = 15) {
  const start = Math.max(0, Math.min(active - Math.floor(limit / 2), count - limit));
  return Array.from({ length: Math.min(count, limit) }, (_, index) => start + index);
}

export function visibleRatio(rect, top, bottom) {
  if (rect.height <= 0) return 0;
  return Math.max(0, Math.min(rect.bottom, bottom) - Math.max(rect.top, top)) / rect.height;
}
