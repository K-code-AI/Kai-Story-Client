<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import {
    api,
    ApiError,
    fileToBase64,
    type LoreImportPreview,
    type World
  } from '#lib/api';
  import { authToken } from '#lib/config';

  /** The Server refuses a lorebook past this, so say so before reading it. */
  const MAX_BOOK_BYTES = 8 * 1024 * 1024;

  let worlds = $state<World[]>([]);
  let loading = $state(true);
  let error = $state('');
  let notice = $state('');
  let busy = $state(false);
  let making = $state(false);
  let draft = $state({ name: '', description: '' });
  let pending = $state<LoreImportPreview | null>(null);
  /** null means "as its own setting"; a number means "add these entries there". */
  let destination = $state<number | null>(null);
  let picker: HTMLInputElement;

  onMount(() => {
    if (!$authToken) {
      goto('/');
      return;
    }
    load();
  });

  async function load() {
    loading = true;
    error = '';
    try {
      worlds = (await api.worlds()).worlds;
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Failed to load worlds';
      if (e instanceof ApiError && e.status === 401) goto('/');
    } finally {
      loading = false;
    }
  }

  async function createWorld() {
    const name = draft.name.trim();
    if (!name) {
      error = 'A setting needs a name.';
      return;
    }
    busy = true;
    error = '';
    try {
      const created = await api.createWorld({
        name,
        description: draft.description.trim() || null
      });
      await load();
      goto(`/worlds/${created.id}`);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not create that setting';
    } finally {
      busy = false;
    }
  }

  async function onPick() {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    error = '';
    notice = '';
    if (file.size > MAX_BOOK_BYTES) {
      error = `${file.name} is bigger than the 8 MB a lorebook can be.`;
      return;
    }
    busy = true;
    try {
      pending = await api.importLorebook(await fileToBase64(file), file.name);
      // One book, one obvious answer: adding to what you already have is the
      // common case after fixing a file, so preselect the world it matches.
      destination = pending.duplicate_of?.id ?? null;
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'That file could not be read as a lorebook';
    } finally {
      busy = false;
    }
  }

  async function confirmImport(force: boolean) {
    if (!pending) return;
    busy = true;
    error = '';
    try {
      const created = await api.confirmLoreImport(
        pending.token,
        destination,
        force || pending.is_duplicate
      );
      pending = null;
      notice = `${created.imported.entries} entries in${
        created.imported.already_there
          ? `, ${created.imported.already_there} already there`
          : ''
      }.`;
      await load();
      goto(`/worlds/${created.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'import_expired') {
        pending = null;
        error = 'That preview timed out. Pick the file again.';
      } else {
        error = e instanceof ApiError ? e.message : 'Import failed';
      }
    } finally {
      busy = false;
    }
  }

  function origin(what: string): string {
    return what === 'character_book' ? 'a book carried by a character card' : 'a World Info file';
  }
</script>

<div class="page">
  <header>
    <h1>Worlds</h1>
    <div class="spacer"></div>
    <button class="new" disabled={busy} onclick={() => picker.click()}>
      {busy ? 'Reading…' : '+ Import lorebook'}
    </button>
    <button class="ghost" disabled={busy} onclick={() => (making = !making)}>+ New</button>
    <a class="ghost folder" href="/import">Whole folder</a>
    <input bind:this={picker} type="file" accept=".json,application/json" hidden onchange={onPick} />
  </header>

  {#if making}
    <form
      class="maker"
      onsubmit={(e) => {
        e.preventDefault();
        createWorld();
      }}
    >
      <input type="text" placeholder="Ashfall Reach" bind:value={draft.name} maxlength={200} />
      <input
        type="text"
        placeholder="One line about it — what a visitor would need to know"
        bind:value={draft.description}
      />
      <div class="row">
        <button class="new" type="submit" disabled={busy}>Create</button>
        <button class="ghost" type="button" disabled={busy} onclick={() => (making = false)}>
          Cancel
        </button>
      </div>
    </form>
  {/if}

  {#if pending}
    <section class="preview">
      <h2>{pending.preview.name || 'Untitled book'}</h2>
      <p class="dim small">
        Read from {origin(pending.preview.origin)} · {pending.preview.entries} entries ·
        {pending.preview.constants} always on · {pending.preview.keyed} with trigger words
        {#if pending.preview.disabled}· {pending.preview.disabled} switched off{/if}
      </p>

      {#if pending.preview.description}
        <p class="body">{pending.preview.description}</p>
      {/if}

      <ul class="sample">
        {#each pending.preview.sample as e (e.title)}
          <li>
            <span class="s-title">{e.title || 'Untitled entry'}</span>
            {#if e.keys.length}
              <span class="s-keys">{e.keys.join(', ')}</span>
            {:else}
              <span class="s-keys dim">{e.constant ? 'always in the scene' : 'background'}</span>
            {/if}
            {#if !e.enabled}<span class="off">off</span>{/if}
          </li>
        {/each}
      </ul>
      {#if pending.preview.entries > pending.preview.sample.length}
        <p class="dim small">
          …and {pending.preview.entries - pending.preview.sample.length} more.
        </p>
      {/if}

      {#if pending.preview.unacted.length}
        <p class="warn-box">
          {pending.preview.unacted.join(' ')} They stay in your entry so nothing is lost, but they
          will not shape the story.
        </p>
      {/if}
      {#each pending.preview.warnings as warning (warning)}
        <p class="warn-box">{warning}</p>
      {/each}

      {#if pending.is_duplicate}
        <p class="warn-box">
          {pending.duplicate_of?.name ?? 'This book'} is already here, entry for entry. Adding again
          would make a second copy.
        </p>
      {/if}

      <label class="dest">
        <span class="dim small">Where it goes</span>
        <select bind:value={destination}>
          <option value={null}>As a new world</option>
          {#each worlds as w (w.id)}
            <option value={w.id}>Into {w.name}</option>
          {/each}
        </select>
      </label>

      <div class="row">
        <button
          class="new"
          disabled={busy}
          onclick={() => confirmImport(false)}
        >
          {pending.is_duplicate ? 'Add anyway' : 'Write it down'}
        </button>
        <button class="ghost" disabled={busy} onclick={() => (pending = null)}>Cancel</button>
      </div>
    </section>
  {/if}

  {#if error}
    <p class="error-text">{error}</p>
  {/if}
  {#if notice}
    <p class="dim small">{notice}</p>
  {/if}

  {#if loading}
    <p class="dim">Loading…</p>
  {:else if worlds.length === 0}
    <div class="empty">
      <div class="empty-icon">◍</div>
      <p class="dim">No worlds yet.</p>
      <p class="dim small">
        Write one by hand, or bring a World Info file from elsewhere and it lands here with its
        trigger words intact.
      </p>
    </div>
  {:else}
    <ul>
      {#each worlds as w (w.id)}
        <li>
          <button class="world-card" onclick={() => goto(`/worlds/${w.id}`)}>
            <span class="w-name"
              >{w.name}{#if w.published}<span class="mark" title="On the shared shelf"> ◈</span
                >{/if}</span
            >
            {#if w.description}
              <span class="w-line">{w.description}</span>
            {/if}
            <span class="w-meta"
              >{w.lore_count ?? w.lore.length} entries ·
              {new Date(w.updated_at).toLocaleDateString()}</span
            >
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .page {
    max-width: 640px;
    margin: 0 auto;
    padding: 24px 16px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 14px;
  }
  h1 {
    margin: 0;
    font-size: 1.4rem;
  }
  .spacer {
    flex: 1;
  }
  .new {
    padding: 7px 14px;
    font-size: 0.9rem;
  }
  .ghost {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 7px 14px;
    font-size: 0.9rem;
    cursor: pointer;
  }
  /* A folder of ninety things is a different job from one file, so the page for
     it is one link away from both libraries rather than somewhere to hunt for. */
  a.ghost {
    text-decoration: none;
    display: inline-flex;
    align-items: center;
  }

  .maker,
  .preview {
    background: var(--bg-raised);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 14px 16px;
    display: grid;
    gap: 8px;
    margin-bottom: 18px;
  }
  .preview {
    border-color: var(--accent);
  }
  .preview h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  .maker input {
    padding: 8px 10px;
    font-size: 0.9rem;
  }
  .body {
    margin: 0;
    font-family: var(--font-story);
    font-size: 0.92rem;
  }
  .sample {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 4px;
  }
  .sample li {
    display: flex;
    gap: 8px;
    align-items: baseline;
    font-size: 0.85rem;
    border-left: 2px solid var(--border);
    padding-left: 8px;
  }
  .s-title {
    font-weight: 600;
  }
  .s-keys {
    color: var(--text-dim);
    font-size: 0.78rem;
  }
  .off {
    font-size: 0.68rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--warn);
  }
  .warn-box {
    margin: 0;
    font-size: 0.82rem;
    color: var(--warn);
    border-left: 2px solid var(--warn);
    padding-left: 10px;
  }
  .dest {
    display: grid;
    gap: 4px;
  }
  .dest select {
    padding: 7px 9px;
    font-size: 0.9rem;
  }
  .row {
    display: flex;
    gap: 8px;
  }
  .empty {
    text-align: center;
    padding: 56px 12px;
  }
  .empty-icon {
    font-size: 2.6rem;
    opacity: 0.6;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 10px;
  }
  .world-card {
    width: 100%;
    text-align: left;
    background: var(--bg-raised);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 12px 14px;
    display: grid;
    gap: 3px;
    cursor: pointer;
  }
  .world-card:hover {
    border-color: var(--accent);
  }
    /* Same glyph as a shared card: one mark, one meaning across the library. */
  .mark {
    color: var(--accent);
    font-size: 0.72rem;
  }
  .w-name {
    font-weight: 600;
  }
  .w-line {
    color: var(--text-dim);
    font-size: 0.85rem;
    font-family: var(--font-story);
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .w-meta {
    color: var(--text-dim);
    font-size: 0.72rem;
  }
</style>
