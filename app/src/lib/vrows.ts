// Windowed lists (import-free, node-tested): of `n` rows of `rowH` px, which ones a view shows.

/** The rows to render, `[start, end)`, for a view spanning `top`..`bottom` px measured from the list's first row,
 *  plus `overscan` rows on each side so a fast scroll does not show a gap before the next render. */
export function visibleRange(n: number, rowH: number, top: number, bottom: number, overscan: number): { start: number; end: number } {
  if (n <= 0 || rowH <= 0) return { start: 0, end: 0 };
  const start = Math.min(n, Math.max(0, Math.floor(top / rowH) - overscan));
  const end = Math.min(n, Math.max(start, Math.ceil(bottom / rowH) + overscan));
  return { start, end };
}

/** `list` cut into stretches, in order: consecutive closed items share one (equal height: windowed), each open item
 *  gets its own (always mounted), so opening or closing one item never regroups another open one. */
export function runs<T>(list: T[], isOpen: (item: T) => boolean): { open: boolean; items: T[] }[] {
  const out: { open: boolean; items: T[] }[] = [];
  for (const item of list) {
    const open = isOpen(item);
    const last = out[out.length - 1];
    if (last && !open && !last.open) last.items.push(item);
    else out.push({ open, items: [item] });
  }
  return out;
}
