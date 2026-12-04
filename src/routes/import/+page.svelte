<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import {
    api,
    ApiError,
    fileToBase64,
    type ArchiveImportResult,
    type ArchivePreview,
    type ArchiveRow,
    type ImportPreview
  } from '#lib/api';
  import { authToken } from '#lib/config';

  /** The Server refuses an archive past this, so say so before reading the file. */
  const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;

  let picker: HTMLInputElement | undefined = $state(undefined);
  /** A folder: ninety verdicts. Null until a zip is read. */
  let manifest = $state<ArchivePreview | null>(null);
  /** One card, through the door that has always taken one card. */
  let single = $state<ImportPreview | null>(null);
  let result = $state<ArchiveImportResult | null>(null);
  let busy = $state(false);
  let error = $state('');
  let showSkipped = $state(false);

  const arriving = $derived(manifest ? manifest.counts.characters + manifest.counts.worlds : 0);
  const waiting = $derived(manifest ? manifest.counts.already_here : 0);
  /** The rows worth reading first: everything arriving, then the repeats. */
  const rows = $derived.by(() => {
    if (!manifest) return [] as ArchiveRow[];
    const fresh = manifest.items.filter((row) => !row.already_here);
    return [...fresh, ...manifest.items.filter((row) => row.already_here)];
  });

  onMount(() => {
    if (!$authToken) goto('/');
  });

  async function onPick() {
    const file = picker?.files?.[0];
    if (picker) picker.value = '';
    if (!file) return;
    error = '';
    result = null;
    manifest = null;
    single = null;
    showSkipped = false;
    if (file.size > MAX_ARCHIVE_BYTES) {
      error = `${file.name} is bigger than the 64 MB an archive can be.`;
      return;
    }
    busy = true;
    try {
      const encoded = await fileToBase64(file);
      if (file.name.toLowerCase().endsWith('.zip')) {
        manifest = await api.importArchive(encoded, file.name);
        // A folder where nothing was passed over needs no explanation; one where
        // a third of it was is exactly the case that must not be collapsible.
        showSkipped = manifest.counts.passed_over > 0 && arriving === 0;
      } else {
        single = await api.importCard(encoded, file.name);
      }
    } catch (e) {
      error = describe(e);
    } finally {
      busy = false;
    }
  }

  async function bringIn(force = false) {
    if (!manifest) return;
    const token = manifest.token;
    busy = true;
    error = '';
    try {
      result = await api.confirmArchiveImport(token, force);
      manifest = null;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'import_expired') {
        manifest = null;
        error = 'That preview timed out. Pick the folder again.';
      } else {
        error = describe(e);
      }
    } finally {
      busy = false;
    }
  }

  async function bringInCard() {
    if (!single) return;
    const token = single.token;
    busy = true;
    error = '';
    try {
      const created = await api.confirmImport(token, single.is_duplicate);
      goto(`/characters/${created.id}`);
    } catch (e) {
      error = describe(e);
    } finally {
      busy = false;
    }
  }

  function describe(e: unknown): string {
    if (e instanceof ApiError) return e.message;
    return 'That file could not be read';
  }

  function kindIcon(kind: string): string {
    if (kind === 'world') return '◍';
    return kind === 'character + world' ? '❖◍' : '❖';
  }

  function size(bytes: number): string {
    return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
  }
</script>

<div class="page">
  <header>
    <div>
      <h1>Bring a folder in</h1>
      <p class="sub">
        A zip of your cards and worlds from another front-end. Nothing is written until you say so.
      </p>
    </div>
    <button class="pick" onclick={() => picker?.click()} disabled={busy}>
      {busy ? 'Reading…' : 'Choose a file'}
    </button>
    <input
      bind:this={picker}
      type="file"
      accept=".zip,.png,.json"
      class="hidden"
      onchange={onPick}
    />
  </header>

  {#if error}
    <p class="error">{error}</p>
  {/if}

  {#if result}
    <section class="done">
      <h2>{result.message}</h2>
      <ul>
        {#each result.created as item}
          <li>
            <span class="icon">{kindIcon(item.kind)}</span>
            <a href={item.kind === 'world' ? `/worlds/${item.id}` : `/characters/${item.id}`}>
              {item.name}
            </a>
            {#if item.entries !== undefined}<span class="dim">{item.entries} lore</span>{/if}
            {#if item.carried_by}<span class="dim">carried by {item.carried_by}</span>{/if}
          </li>
        {/each}
      </ul>
      {#if result.created_total > result.created.length}
        <p class="dim">…and {result.created_total - result.created.length} more.</p>
      {/if}
      <p class="links">
        <a href="/characters">See the cast</a>
        <a href="/worlds">See the worlds</a>
      </p>
    </section>
  {:else if manifest}
    <section class="counts">
      <span>{manifest.counts.characters} characters</span>
      <span>{manifest.counts.worlds} worlds</span>
      <span>{manifest.counts.lore_entries} lore entries</span>
      {#if waiting}
        <span class="warn">{waiting} you already have</span>
      {/if}
      {#if manifest.counts.passed_over}
        <button class="linkish" onclick={() => (showSkipped = !showSkipped)}>
          {manifest.counts.passed_over} passed over
        </button>
      {/if}
    </section>

    {#if arriving === 0}
      <p class="empty">
        Nothing in {manifest.archive ?? 'that folder'} is something Kai can bring in that you do not
        already have.
      </p>
    {/if}

    <ul class="manifest">
      {#each rows as row (row.path)}
        <li class="row" class:repeat={row.already_here}>
          <span class="icon">{kindIcon(row.kind)}</span>
          <span class="name">{row.name}</span>
          {#if row.entries !== undefined}<span class="dim">{row.entries} lore</span>{/if}
          {#if row.duplicates.length}
            {#each row.duplicates as dup}
              <span class="badge">{dup.kind} already in {dup.where}</span>
            {/each}
          {/if}
          <span class="path">{row.path}</span>
          <span class="dim">{size(row.size)}</span>
          {#if row.notes}
            <ul class="notes">
              {#each row.notes as note}<li>{note}</li>{/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>

    {#if showSkipped && manifest.skipped.length}
      <ul class="skipped">
        {#each manifest.skipped as item (item.path)}
          <li>
            <span class="path">{item.path}</span>
            <span class="dim">{item.reason}</span>
          </li>
        {/each}
        {#if manifest.skipped_total > manifest.skipped.length}
          <li class="dim">…and {manifest.skipped_total - manifest.skipped.length} more.</li>
        {/if}
      </ul>
    {/if}

    <div class="actions">
      <button class="primary" onclick={() => bringIn(false)} disabled={busy || arriving === 0}>
        {busy ? 'Bringing them in…' : `Bring in ${arriving} ${arriving === 1 ? 'thing' : 'things'}`}
      </button>
      {#if waiting}
        <button onclick={() => bringIn(true)} disabled={busy}>
          Bring in the {waiting} you already have too
        </button>
      {/if}
      <button class="quiet" onclick={() => (manifest = null)} disabled={busy}>Start over</button>
    </div>
  {:else if single}
    <section class="single">
      <h2>{single.preview.name}</h2>
      <p>{single.preview.summary}</p>
      {#if single.preview.greeting}
        <p class="greeting">{single.preview.greeting}</p>
      {/if}
      {#if single.preview.warnings.length || single.preview.unacted.length}
        <ul class="notes">
          {#each single.preview.warnings as warning}<li>{warning}</li>{/each}
          {#each single.preview.unacted as field}
            <li>{field} has nowhere to go in Kai and will be kept as it was</li>
          {/each}
        </ul>
      {/if}
      <div class="actions">
        <button class="primary" onclick={bringInCard} disabled={busy}>
          Bring in {single.preview.name}
        </button>
        <button class="quiet" onclick={() => (single = null)} disabled={busy}>Cancel</button>
      </div>
    </section>
  {:else}
    <p class="hint">
      One file at a time works too — a card <em>.png</em> or <em>.json</em> comes in the same way it
      always has. A single lorebook goes in from <a href="/worlds">Worlds</a>, where you can choose
      which setting it joins.
    </p>
  {/if}
</div>

<style>
  .page {
    padding: 20px 16px 40px;
    max-width: 780px;
    margin: 0 auto;
  }
  header {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 8px;
  }
  header > div {
    flex: 1;
  }
  h1 {
    font-size: 1.3rem;
    margin: 0 0 4px;
  }
  h2 {
    font-size: 1.1rem;
    margin: 0 0 6px;
  }
  .sub {
    color: var(--text-dim);
    margin: 0;
    font-size: 0.9rem;
  }
  .hidden {
    display: none;
  }
  button {
    font: inherit;
    border: 1px solid var(--border);
    background: var(--bg-raised);
    color: inherit;
    border-radius: var(--radius);
    padding: 8px 12px;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .quiet {
    background: none;
    color: var(--text-dim);
  }
  .linkish {
    background: none;
    border: none;
    padding: 0;
    color: var(--text-dim);
    text-decoration: underline;
  }
  .error {
    color: var(--warn);
    margin: 10px 0;
  }
  .hint {
    color: var(--text-dim);
    font-size: 0.9rem;
  }
  .empty {
    color: var(--text-dim);
  }
  .counts {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 0.85rem;
    color: var(--text-dim);
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .counts .warn {
    color: var(--warn);
  }
  .manifest,
  .skipped {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .row.repeat {
    opacity: 0.6;
  }
  .icon {
    color: var(--accent);
  }
  .name {
    font-weight: 600;
  }
  .path {
    font-size: 0.75rem;
    color: var(--text-dim);
    word-break: break-all;
  }
  .dim {
    font-size: 0.78rem;
    color: var(--text-dim);
  }
  .badge {
    font-size: 0.7rem;
    border: 1px solid var(--warn);
    color: var(--warn);
    border-radius: 999px;
    padding: 1px 7px;
  }
  .notes {
    flex-basis: 100%;
    margin: 2px 0 0;
    padding-left: 18px;
    font-size: 0.78rem;
    color: var(--text-dim);
  }
  .skipped li {
    display: flex;
    gap: 8px;
    font-size: 0.8rem;
    padding: 3px 0;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 16px;
  }
  .done ul {
    margin: 8px 0;
    padding-left: 4px;
    list-style: none;
  }
  .done li {
    display: flex;
    gap: 8px;
    align-items: baseline;
    padding: 2px 0;
  }
  .links {
    display: flex;
    gap: 14px;
  }
  .single p {
    color: var(--text-dim);
  }
  .greeting {
    font-family: var(--font-story);
    border-left: 2px solid var(--border);
    padding-left: 10px;
  }
</style>
