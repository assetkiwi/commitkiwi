<script lang="ts" module>
  // Full path lists per commit tree (the TREE count and the tree filter); a few, they can be large.
  const lists = new Map<string, Promise<string[]>>();
  // LRM on both ends: a path keeps its own order inside an rtl box (leading "." or trailing "/" stay put)
  const ltr = (s: string) => `\u200e${s}\u200e`;
</script>

<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
  import { api } from "../lib/api";
  import { app } from "../lib/state.svelte";
  import { loadDetail } from "../lib/commitCache";
  import type { Tab } from "../lib/state.svelte";
  import type { Commit, Detail, Status, WorkFile } from "../lib/types";
  import FileTree from "./FileTree.svelte";
  import VRows from "./VRows.svelte";
  import { showContextMenu } from "../lib/mainMenu";
  import { FILE, commitFileMenu, workFileMenu } from "../lib/contextMenus";
  import { runCommand } from "../lib/commands";

  let { tab, mode = $bindable(), filter = false, onfilterclose = () => {}, work, showWork, commit, from, treeOid, current, onworkfile, oncommitfile, onopen }: {
    tab: Tab;
    mode: "changes" | "tree";
    /** the filter box is open (toggle_files_filter) */
    filter?: boolean; onfilterclose?: () => void;
    work: Status | null;
    /** the details pane shows the working copy: Changes lists it instead of a commit's files */
    showWork: boolean;
    commit: Commit | null; from: Commit | null;
    treeOid: string | null;
    /** what the details pane shows: `u:`/`s:`/`c:`/`t:` + path */
    current: string | null;
    onworkfile: (path: string, staged: boolean) => void;
    oncommitfile: (path: string) => void;
    onopen: (path: string) => void;
  } = $props();

  let q = $state("");
  let input = $state<HTMLInputElement>();
  $effect(() => { if (filter) input?.focus(); else q = ""; });
  const match = (p: string) => !q.trim() || p.toLowerCase().includes(q.trim().toLowerCase());
  const closed = new SvelteSet<string>();
  const flip = (k: string) => (closed.has(k) ? closed.delete(k) : closed.add(k));

  // ---- Changes: the working copy by status, or the selected commit's files
  const files = $derived(work?.files ?? []);
  const sections = $derived<[string, string, WorkFile[], boolean][]>([
    ["unmerged", "UNMERGED", files.filter((f) => f.kind === "conflicted"), false],
    ["modified", "MODIFIED", files.filter((f) => f.kind === "changed" && f.worktree !== "."), false],
    ["untracked", "UNTRACKED", files.filter((f) => f.kind === "untracked"), false],
    ["staged", "STAGED", files.filter((f) => f.kind === "changed" && f.index !== "."), true],
  ]);
  /** the section header that carries the filter button: the first one shown */
  const firstKey = $derived(mode === "tree" ? "tree" : showWork ? sections.find((x) => x[2].length)?.[0] : "changes");
  let detail = $state.raw<Detail | null>(null);
  let error = $state("");
  $effect(() => {
    if (showWork || mode !== "changes" || !commit) { detail = null; return; }
    let live = true;
    error = "";
    loadDetail(tab, commit.oid, from?.oid ?? null).then((d) => { if (live) detail = d; }).catch((e) => { if (live) error = String(e); });
    return () => { live = false; };
  });

  // ---- Tree: count and filter need every path (fetched once per commit while Tree is shown)
  let all = $state.raw<string[] | null>(null);
  $effect(() => {
    const oid = treeOid;
    all = null;
    if (mode !== "tree" || !oid) return;
    const key = `${tab.id}|${oid}`;
    let p = lists.get(key);
    if (!p) {
      if (lists.size >= 4) lists.delete(lists.keys().next().value!);
      p = api.files(tab.location, tab.path, oid);
      p.catch(() => lists.delete(key));
      lists.set(key, p);
    }
    let live = true;
    p.then((l) => { if (live) all = l; }).catch((e) => { if (live) error = String(e); });
    return () => { live = false; };
  });
  const found = $derived(all && q.trim() ? all.filter(match) : null);
  const treeSel = $derived(current?.startsWith("t:") ? current.slice(2) : null);
  // right-click: the same menus as the details pane's file bands
  const menu = (e: MouseEvent, [defs, vars]: [import("../lib/menu").MenuDef[], Record<string, unknown>]) => showContextMenu(e, defs, vars);
  // the row showing its whole path: a sideways scroll opens it, leaving the row cuts it again
  let wide = $state<string | null>(null);
  const slide = (key: string) => ({
    onwheel: (e: WheelEvent) => { if (app.prefs.path_scroll && Math.abs(e.deltaX) > Math.abs(e.deltaY)) wide = key; },
    onmouseleave: () => { if (wide === key) wide = null; },
  });
  const treeMenu = (e: MouseEvent, p: string) => showContextMenu(e, FILE, { path: p, commit: treeOid, exists: true, tracked: true });
</script>

{#snippet sec(key: string, title: string, count: number | string)}
  <div class="fsh">
    <button class="fsec" aria-expanded={!closed.has(key)} onclick={() => flip(key)}>
      <svg class="i chev" class:open={!closed.has(key)}><use href="#i-chevron" /></svg>{title} ({count})
    </button>
    <!-- the filter lives in the first section header so the Locations/Commits/Files tabs keep one width -->
    {#if key === firstKey}<button class="ib mag" class:on={filter} aria-label="Filter files" title="Filter files" aria-pressed={filter} onclick={() => runCommand("toggle_files_filter")}><svg class="i"><use href="#i-search" /></svg></button>{/if}
  </div>
{/snippet}

{#snippet path(p: string, key: string)}
  {@const cut = app.prefs.path_truncation}
  {#if wide === key}<span class="t full" title={p} {@attach (el) => { el.scrollLeft = cut === "end" ? 0 : el.scrollWidth; }}>{p}</span>
  {:else if cut === "end"}<span class="t" title={p}>{p}</span>
  {:else if cut === "start"}<span class="t tail" title={p}>{ltr(p)}</span>
  <!-- middle: the head ends in "…", the tail is clipped from its left; the head gives way twice as fast (keeps the file name) -->
  {:else}<span class="t mid" title={p}><span class="head">{p.slice(0, p.length >> 1)}</span><span class="tail">{ltr(p.slice(p.length >> 1))}</span></span>{/if}
{/snippet}

<div class="filespane">
  {#if filter}
    <div class="sfilter">
      <input bind:this={input} bind:value={q} placeholder="e.g., main.c" aria-label="Filter files" spellcheck="false" autocomplete="off"
        data-control="text_control filter_input files_filter" />
      <button class="ib" aria-label="Close filter" onclick={onfilterclose}><svg class="i"><use href="#i-x" /></svg></button>
    </div>
  {/if}
  <div class="fbody">
    {#if error}<p class="err pad" role="alert">{error}</p>{/if}
    {#if mode === "changes" && showWork}
      {#if !work}<p class="hint pad">Loading…</p>
      {:else if !files.length}<p class="hint pad">No changes</p>{/if}
      {#each sections as [key, title, list, staged] (key)}
        {@const shown = list.filter((f) => match(f.path))}
        {#if list.length}
          {@render sec(key, title, shown.length)}
          {#if !closed.has(key)}
            <VRows items={shown} key={(f) => f.path}>
              {#snippet row(f)}
                <button class="fr" class:sel={current === `${staged ? "s" : "u"}:${f.path}`} onclick={() => onworkfile(f.path, staged)} oncontextmenu={(e) => menu(e, workFileMenu(f, staged))} aria-label={f.path} {...slide(`${staged ? "s" : "u"}:${f.path}`)}>{@render path(f.path, `${staged ? "s" : "u"}:${f.path}`)}</button>
              {/snippet}
            </VRows>
          {/if}
        {/if}
      {/each}
    {:else if mode === "changes"}
      {#if !commit}<p class="hint pad">No commit selected</p>
      {:else if !detail}{#if !error}<p class="hint pad">Loading…</p>{/if}
      {:else}
        {@const shown = detail.files.filter((f) => match(f.path))}
        {@render sec("changes", "CHANGES", shown.length)}
        {#if !closed.has("changes")}
          <VRows items={shown} key={(f) => f.path}>
            {#snippet row(f)}
              <button class="fr" class:sel={current === `c:${f.path}`} onclick={() => oncommitfile(f.path)} oncontextmenu={(e) => menu(e, commitFileMenu(f, commit.oid, from?.oid ?? null, false))} aria-label={f.path} {...slide(`c:${f.path}`)}>{@render path(f.path, `c:${f.path}`)}</button>
            {/snippet}
          </VRows>
        {/if}
      {/if}
    {:else if treeOid}
      {@render sec("tree", "TREE", found ? found.length : all ? all.length : "…")}
      {#if !closed.has("tree")}
        {#if found}
          <VRows items={found} key={(p) => p}>
            {#snippet row(p)}<button class="fr" class:sel={treeSel === p} onclick={() => onopen(p)} oncontextmenu={(e) => treeMenu(e, p)} aria-label={p} {...slide(p)}>{@render path(p, p)}</button>{/snippet}
          </VRows>
        {:else}
          <FileTree {tab} oid={treeOid} reveal={treeSel} selected={treeSel} {onopen} oncontext={treeMenu} />
        {/if}
      {/if}
    {:else}
      <p class="hint pad">No commits yet.</p>
    {/if}
  </div>
  <div class="seg fmode" role="tablist" aria-label="Files mode">
    <button role="tab" class:on={mode === "changes"} aria-selected={mode === "changes"} onclick={() => (mode = "changes")}>Changes</button>
    <button role="tab" class:on={mode === "tree"} aria-selected={mode === "tree"} onclick={() => (mode = "tree")}>Tree</button>
  </div>
</div>
