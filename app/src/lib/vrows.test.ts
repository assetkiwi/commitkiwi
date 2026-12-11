import { test } from "node:test";
import assert from "node:assert/strict";
import { runs, visibleRange } from "./vrows.ts";

test("visibleRange", () => {
  assert.deepEqual(visibleRange(20_000, 20, 0, 400, 10), { start: 0, end: 30 }, "top of the list");
  assert.deepEqual(visibleRange(20_000, 20, 100_000, 100_400, 10), { start: 4990, end: 5030 }, "middle");
  assert.deepEqual(visibleRange(20_000, 20, 399_900, 400_300, 10), { start: 19_985, end: 20_000 }, "end, clamped");
  assert.deepEqual(visibleRange(50, 20, -300, 100, 5), { start: 0, end: 10 }, "list starts below the view's top");
  assert.deepEqual(visibleRange(50, 20, 2000, 2400, 5), { start: 50, end: 50 }, "scrolled past the list: nothing");
  assert.deepEqual(visibleRange(50, 20, 900, 1300, 5), { start: 40, end: 50 }, "its last rows at the view's top");
  assert.deepEqual(visibleRange(50, 20, -900, -500, 5), { start: 0, end: 0 }, "list wholly below the view");
  assert.deepEqual(visibleRange(0, 20, 0, 400, 10), { start: 0, end: 0 });
  assert.deepEqual(visibleRange(10, 0, 0, 400, 10), { start: 0, end: 0 }, "row height not measured yet");
});

test("runs", () => {
  const open = (n: number) => n % 10 === 0;
  assert.deepEqual(runs([1, 2, 10, 20, 3], open), [{ open: false, items: [1, 2] }, { open: true, items: [10] }, { open: true, items: [20] }, { open: false, items: [3] }]);
  assert.deepEqual(runs([], open), []);
  assert.deepEqual(runs([1, 2, 3], open), [{ open: false, items: [1, 2, 3] }], "all closed: one stretch");
  assert.equal(runs(Array.from({ length: 20_000 }, (_, i) => i + 1), () => false).length, 1);
});
