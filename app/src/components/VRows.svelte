<script lang="ts" generics="T">
  // A windowed list of equal-height rows (equal margins too) inside the nearest scrolling ancestor: only the rows in (or near) the view
  // exist, padding stands in for the rest, so 100,000 rows cost what 50 do. Several can share one scroll container.
  import type { Snippet } from "svelte";
  import { visibleRange } from "../lib/vrows";

  let { items, key, row, overscan = 15 }: { items: T[]; key: (item: T) => string; row: Snippet<[T]>; overscan?: number } = $props();

  let el = $state<HTMLElement>();
  let rowH = $state(0); // measured from a rendered row (follows zoom and font changes)
  let range = $state({ start: 0, end: 60 }); // before the first measurement: enough rows to fill a tall pane

  const scroller = (node: HTMLElement): HTMLElement => {
    for (let p = node.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
    return document.documentElement;
  };

  function update() {
    if (!el) return;
    // the row pitch: first row's top to the second's (counts margins between rows), else one row with its margins
    const [a, b] = el.children;
    if (a && b) rowH = b.getBoundingClientRect().top - a.getBoundingClientRect().top || rowH;
    else if (a) { const cs = getComputedStyle(a); rowH = a.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom) || rowH; }
    const box = scroller(el).getBoundingClientRect();
    const top = box.top - el.getBoundingClientRect().top; // the view's top, measured from the list's first row
    range = rowH ? visibleRange(items.length, rowH, top, top + box.height, overscan) : { start: 0, end: Math.min(items.length, 60) };
  }

  $effect(() => {
    if (!el) return;
    const s = scroller(el);
    const ro = new ResizeObserver(update); // also fires once on observe: the first measurement
    ro.observe(s);
    // anything else in the scroller changed (this list's items, a section above collapsed, another list's padding):
    // this list may have moved without a scroll. Settles: an unchanged range changes nothing in the DOM.
    const mo = new MutationObserver(update);
    mo.observe(s, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
    s.addEventListener("scroll", update, { passive: true });
    return () => { ro.disconnect(); mo.disconnect(); s.removeEventListener("scroll", update); };
  });

  // a short list is rendered whole: windowing it saves nothing, and every row stays findable (Cmd+F, screen readers)
  const SMALL = 100;
  const start = $derived(items.length <= SMALL ? 0 : Math.min(range.start, items.length));
  const end = $derived(items.length <= SMALL ? items.length : Math.min(range.end, items.length));
</script>

<div class="vrows" bind:this={el} style:padding-top="{start * rowH}px" style:padding-bottom="{(items.length - end) * rowH}px">
  {#each items.slice(start, end) as item (key(item))}{@render row(item)}{/each}
</div>
