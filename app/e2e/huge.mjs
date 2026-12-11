// A runaway working copy (20,000 changed files, e.g. a copied vendor folder): the view pages its file cards
// instead of rendering them all. Run: node e2e/huge.mjs (dev server up).
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 850 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.addInitScript(() => { globalThis.__mockBig = 20_000; globalThis.__mockWatchEvents = true; });
await page.goto("http://127.0.0.1:1420");
await page.getByRole("button", { name: "Open Repository", exact: true }).waitFor();
await page.getByPlaceholder("~/projects/my-repo").fill("/work/demo-repo");
const t0 = Date.now();
await page.getByRole("button", { name: "Open Repository", exact: true }).click();
const view = page.locator(".tabview:not(.off)");
await view.locator(".workrow .s", { hasText: "20000 unstaged files" }).waitFor();
await view.locator(".workrow").click();
const wd = view.locator(".details.work");
await wd.locator(".file > h3").first().waitFor();
const ms = Date.now() - t0;
console.log(`${await wd.locator(".file > h3").count()} cards, ${await page.evaluate(() => document.querySelectorAll("*").length)} DOM nodes, ${ms} ms`);

assert.ok(await wd.locator(".file > h3").count() < 200, "closed cards are windowed");
assert.equal(await wd.locator(".dtabs .dt").count(), 501, "Summary + capped tabs");
assert.ok(await page.evaluate(() => document.querySelectorAll("*").length) < 15_000, "bounded DOM");
assert.ok(ms < 5000, `opens quickly (${ms} ms)`);
assert.equal(await wd.getByRole("button", { name: /more files/ }).count(), 0, "no paging");
const dscroll = wd.locator(".dscroll");
const openCards = wd.locator('.file .fh[aria-expanded="true"]');
// open one card: it stays mounted (same element, diff kept) while the closed cards around it come and go
await wd.locator(".file .fh").nth(3).click();
await wd.locator(".file .wdiff").first().waitFor();
await wd.locator(".file .wdiff").first().evaluate((el) => { el.closest(".file").dataset.mark = "kept"; });
await dscroll.evaluate((el) => { el.scrollTop = el.scrollHeight; });
await wd.locator(".file .fh .path", { hasText: "f19999.php" }).waitFor({ timeout: 3000 });
assert.ok(await wd.locator(".file > h3").count() < 200, "still windowed at the end");
await dscroll.evaluate((el) => { el.scrollTop = 0; });
await wd.locator('.file[data-mark="kept"] .wdiff').waitFor({ timeout: 3000 });
assert.equal(await openCards.count(), 1);
// the section chevron opens at most 500 at once, and closes them all
await wd.locator(".file .fh").nth(3).click(); // close the open one: the chevron then expands
await wd.locator(".wsec .fh", { hasText: "Working Directory" }).click();
await page.waitForFunction(() => document.querySelectorAll('.details.work .file .fh[aria-expanded="true"]').length === 500, null, { timeout: 5000 });
await wd.locator(".wsec .fh", { hasText: "Working Directory" }).click();
await page.waitForFunction(() => document.querySelectorAll('.details.work .file .fh[aria-expanded="true"]').length === 0, null, { timeout: 5000 });
// the Files column lists all 20,000, windowed: few rows exist, the scroll reaches the last one
await view.getByRole("tab", { name: "Files", exact: true }).click();
const fbody = view.locator(".filespane .fbody");
await view.locator(".filespane .fr").first().waitFor();
assert.ok(await view.locator(".filespane .fr").count() < 200, "windowed rows");
// again until the list has measured its rows (before that it is only as tall as its first rows)
await page.waitForFunction(() => {
  const el = document.querySelector(".tabview:not(.off) .filespane .fbody");
  el.scrollTop = el.scrollHeight;
  return !!el.querySelector('.fr[aria-label="big/f19999.php"]');
}, null, { timeout: 3000 });
const last = view.locator('.filespane .fr[aria-label="big/f19999.php"]');
assert.ok(await view.locator(".filespane .fr").count() < 200, "still windowed at the end");
// a file beyond the page, picked in the Files column, still gets its tab
await last.click();
assert.match(await wd.locator(".dtabs .dt.on").innerText(), /f19999\.php/);
assert.equal(await wd.locator(".file > h3").count(), 1, "the one file");
await fbody.evaluate((el) => { el.scrollTop = el.scrollHeight / 2; });
await page.waitForFunction(() => [...document.querySelectorAll(".filespane .fr")].some((b) => { const n = Number(b.getAttribute("aria-label").match(/f(\d+)/)[1]); return n > 9000 && n < 11000; }), null, { timeout: 3000 });
// Tree: a folder of 20,000 files is one windowed list too (no per-folder cap)
await view.getByRole("tab", { name: "Tree", exact: true }).click();
await view.locator(".tree .tn", { hasText: "big" }).first().click();
await view.locator(".tree .tn", { hasText: "f0.php" }).first().waitFor();
assert.ok(await view.locator(".tree .tn").count() < 200, `tree rows windowed (${await view.locator(".tree .tn").count()})`);
assert.equal(await view.locator(".tree .tn", { hasText: /more$/ }).count(), 0, "no '+N more' row");
await page.waitForFunction(() => {
  const el = document.querySelector(".tabview:not(.off) .filespane .fbody");
  el.scrollTop = el.scrollHeight;
  return [...el.querySelectorAll(".tree .tn .t")].some((t) => t.textContent === "f19999.php");
}, null, { timeout: 3000 });
assert.ok(await view.locator(".tree .tn").count() < 200, "still windowed at the end");
await fbody.evaluate((el) => { el.scrollTop = 0; }); // the folder's own row is windowed out down here
await view.locator(".tree .tn", { hasText: "big" }).first().click(); // collapse: the folder's rows go
await page.waitForFunction(() => document.querySelectorAll(".tabview:not(.off) .tree .tn").length < 10, null, { timeout: 3000 });
await view.getByRole("tab", { name: "Changes", exact: true }).click();


// ---- a copied vendor folder: untracked files stay in the summary as one collapsed section (Sublime Merge)
const page2 = await (await browser.newContext({ viewport: { width: 1400, height: 850 } })).newPage();
page2.on("pageerror", (e) => errors.push(String(e)));
await page2.addInitScript(() => { globalThis.__mockUntracked = 21_000; globalThis.__mockWatchEvents = true; });
await page2.goto("http://127.0.0.1:1420");
await page2.getByPlaceholder("~/projects/my-repo").fill("/work/demo-repo");
await page2.getByRole("button", { name: "Open Repository", exact: true }).click();
const v2 = page2.locator(".tabview:not(.off)");
await v2.locator(".workrow").click();
const w2 = v2.locator(".details.work");
const usec = w2.locator(".wsec", { hasText: "Untracked Files" });
await usec.waitFor();
assert.match(await usec.locator(".fh").innerText(), /Untracked Files\s*21,002/);
assert.equal(await usec.locator(".fh").getAttribute("aria-expanded"), "false", "collapsed: more than 20");
assert.ok(await w2.locator(".file > h3").count() < 10, "no untracked cards while collapsed");
assert.equal(await w2.locator(".dtabs .dt", { hasText: "Untracked Files" }).count(), 0, "no list tab");
await usec.locator(".fh").click();
await w2.locator(".file .st-\\?").first().waitFor();
assert.ok(await w2.locator(".file .st-\\?").count() < 200, "untracked cards windowed");
assert.equal(await w2.locator(".file", { has: page2.locator(".st-\\?") }).locator(".diff").count(), 0, "each untracked card closed: no diffs loaded");
assert.equal(await w2.getByRole("button", { name: /more files/ }).count(), 0, "no paging");
await w2.locator(".file", { has: page2.locator(".st-\\?") }).first().locator(".fh").click();
await w2.locator(".file .wdiff, .file .hint").first().waitFor();
await usec.locator(".fh").click();
assert.equal(await w2.locator(".file .st-\\?").count(), 0, "collapses again");
// Files column: collapsing the 21,002 untracked rows brings the staged list (far below) into view: it must fill
// itself without a scroll
await v2.getByRole("tab", { name: "Files", exact: true }).click();
await v2.locator(".fsec", { hasText: "UNTRACKED" }).click();
await v2.locator(".fsh", { hasText: "STAGED" }).locator("+ .vrows .fr").first().waitFor({ timeout: 2000 });

assert.deepEqual(errors, [], "no console/page errors");
console.log(`huge e2e ok (${ms} ms)`);
await browser.close();
