<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import {
    api,
    ApiError,
    fileToBase64,
    type LoreEntry,
    type LoreImportPreview,
    type World
  } from '#lib/api';

  const MAX_BOOK_BYTES = 8 * 1024 * 1024;

  /** What an entry looks like in the form: keys as one line of words. */
  type Draft = {
    id: number | null;
    title: string;
    content: string;
    keys: string;
    constant: boolean;
    enabled: boolean;
    pinned: boolean;
    sort_order: number;
  };

  const blankDraft = (): Draft => ({
    id: null,
    title: '',
    content: '',
    keys: '',
    constant: false,
    enabled: true,
    pinned: false,
    sort_order: 100
  });

  const id = $derived(Number(page.params.id));

  let world = $state<World | null>(null);
  let loading = $state(true);
  let error = $state('');
  let notice = $state('');
  let busy = $state(false);

  let editingSetting = $state(false);
  let setting = $state({ name: '', description: '', rules: '', tech_level: '', magic_level: '' });

  let open = $state(false);
  let draft = $state<Draft>(blankDraft());

  let sharing = $state(false);
  let shareNote = $state('');

  let pending = $state<LoreImportPreview | null>(null);
  let picker = $state<HTMLInputElement | undefined>(undefined);
  /** A second click is what deletes; the first only arms the button. */
  let armed = $state<string | null>(null);

  onMount(load);

  async function load() {
    loading = true;
    error = '';
    try {
      world = await api.world(id);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Failed to load this world';
      if (e instanceof ApiError && e.status === 401) goto('/');
    } finally {
      loading = false;
    }
  }

  function startEditing() {
    if (!world) return;
    setting = {
      name: world.name,
      description: world.description ?? '',
      rules: world.rules ?? '',
      tech_level: world.tech_level ?? '',
      magic_level: world.magic_level ?? ''
    };
    editingSetting = true;
  }

  async function saveSetting() {
    if (!world) return;
    busy = true;
    error = '';
    try {
      await api.updateWorld(world.id, {
        name: setting.name.trim() || world.name,
        description: setting.description.trim() || null,
        rules: setting.rules.trim() || null,
        tech_level: setting.tech_level.trim() || null,
        magic_level: setting.magic_level.trim() || null
      });
      editingSetting = false;
      notice = 'Saved.';
      await load();
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not save this world';
    } finally {
      busy = false;
    }
  }

  async function toggleShare() {
    if (!world) return;
    sharing = true;
    shareNote = '';
    error = '';
    try {
      const res = world.published
        ? await api.unpublishWorld(world.id)
        : await api.publishWorld(world.id);
      // The Server names what a world gives up — the lore book and its trigger
      // words included — so this page quotes it instead of paraphrasing.
      shareNote = res.message;
      world = { ...world, published: res.published, published_at: res.published_at };
    } catch (e) {
      shareNote = '';
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
    } finally {
      sharing = false;
    }
  }

  function startEntry(existing?: LoreEntry) {
    draft = existing
      ? {
          id: existing.id,
          title: existing.title,
          content: existing.content,
          keys: existing.keys.join(', '),
          constant: existing.constant,
          enabled: existing.enabled,
          pinned: existing.pinned,
          sort_order: existing.sort_order
        }
      : blankDraft();
    open = true;
  }

  async function saveEntry() {
    if (!world) return;
    const title = draft.title.trim();
    if (!title) {
      error = 'An entry needs a title — it is the line Kai reads first.';
      return;
    }
    busy = true;
    error = '';
    const body = {
      title,
      content: draft.content,
      keys: draft.keys
        .split(',')
        .map((word) => word.trim())
        .filter(Boolean)
        .slice(0, 40),
      constant: draft.constant,
      enabled: draft.enabled,
      pinned: draft.pinned,
      sort_order: draft.sort_order
    };
    try {
      if (draft.id === null) await api.addLore(world.id, body);
      else await api.updateLore(world.id, draft.id, body);
      open = false;
      await load();
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not save that entry';
    } finally {
      busy = false;
    }
  }

  /** The switch on the row is the one thing worth a click of its own. */
  async function toggle(entry: LoreEntry) {
    if (!world) return;
    busy = true;
    error = '';
    try {
      await api.updateLore(world.id, entry.id, {
        title: entry.title,
        content: entry.content,
        keys: entry.keys,
        constant: entry.constant,
        pinned: entry.pinned,
        sort_order: entry.sort_order,
        enabled: !entry.enabled
      });
      await load();
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not change that entry';
    } finally {
      busy = false;
    }
  }

  async function removeEntry(entry: LoreEntry) {
    if (!world || armed !== `entry:${entry.id}`) {
      armed = `entry:${entry.id}`;
      return;
    }
    busy = true;
    error = '';
    try {
      await api.deleteLore(world.id, entry.id);
      armed = null;
      await load();
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not delete that entry';
    } finally {
      busy = false;
    }
  }

  async function onPick() {
    const input = picker;
    if (!input) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !world) return;
    error = '';
    if (file.size > MAX_BOOK_BYTES) {
      error = `${file.name} is bigger than the 8 MB a lorebook can be.`;
      return;
    }
    busy = true;
    try {
      pending = await api.importLorebook(await fileToBase64(file), file.name);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'That file could not be read as a lorebook';
    } finally {
      busy = false;
    }
  }

  async function confirmImport() {
    if (!pending || !world) return;
    busy = true;
    error = '';
    try {
      const done = await api.confirmLoreImport(pending.token, world.id, true);
      pending = null;
      notice = `${done.imported.entries} added${
        done.imported.already_there ? `, ${done.imported.already_there} already here` : ''
      }.`;
      await load();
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

  async function removeWorld() {
    if (!world) return;
    if (armed !== `world:${world.id}`) {
      armed = `world:${world.id}`;
      return;
    }
    busy = true;
    try {
      await api.deleteWorld(world.id);
      goto('/worlds');
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not delete this world';
      busy = false;
    }
  }

  /** Newest first is how a book reads when you are looking for one entry. */
  const entries = $derived(
    [...(world?.lore ?? [])].sort(
      (a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title)
    )
  );
</script>

<div class="page">
  {#if loading}
    <p class="dim">Loading…</p>
  {:else if !world}
    <p class="error-text">{error || 'This world is not here.'}</p>
    <button class="ghost" onclick={() => goto('/worlds')}>Back to worlds</button>
  {:else}
    <header>
      <div class="head-text">
        <h1>{world.name}</h1>
        {#if world.description}
          <p class="desc">{world.description}</p>
        {/if}
        <p class="dim small">
          {world.lore.length} entries
          {#if world.tech_level}· {world.tech_level}{/if}
          {#if world.magic_level}· {world.magic_level}{/if}
        </p>
        {#if world.origin}
          <p class="dim small">
            Added from {world.origin.creator ?? 'a shared setting'} — “{world.origin.name}”. This
            copy and every entry in it is yours to change, and stays if that one comes down.
          </p>
        {/if}
      </div>
      <div class="spacer"></div>
      <button class="ghost" disabled={busy} onclick={() => picker?.click()}>Import lorebook</button>
      <button class="ghost" disabled={busy} onclick={() => (editingSetting ? (editingSetting = false) : startEditing())}>
        {editingSetting ? 'Close' : 'Edit'}
      </button>
      <input bind:this={picker} type="file" accept=".json,application/json" hidden onchange={onPick} />
    </header>

    <div class="share">
      <button class="ghost" disabled={sharing || busy} onclick={toggleShare}>
        {sharing ? '…' : world.published ? 'Take it off the shelf' : 'Share this world'}
      </button>
      {#if shareNote}
        <span class="dim small">{shareNote}</span>
      {:else if world.published}
        <span class="dim small">
          Out since
          {world.published_at ? new Date(world.published_at).toLocaleDateString() : 'somewhen'}
        </span>
      {:else}
        <span class="dim small">
          The rules and all {world.lore.length} entries go whole, with your name on them — the
          words that bring each one up included.
        </span>
      {/if}
    </div>

    {#if editingSetting}
      <form
        class="panel"
        onsubmit={(e) => {
          e.preventDefault();
          saveSetting();
        }}
      >
        <label>
          <span class="dim small">Name</span>
          <input type="text" bind:value={setting.name} maxlength={200} />
        </label>
        <label>
          <span class="dim small">What this world is</span>
          <textarea rows="3" bind:value={setting.description}></textarea>
        </label>
        <label>
          <span class="dim small">Rules the story may not break</span>
          <textarea rows="3" bind:value={setting.rules}></textarea>
        </label>
        <div class="pair">
          <label>
            <span class="dim small">Tech level</span>
            <input type="text" bind:value={setting.tech_level} maxlength={120} />
          </label>
          <label>
            <span class="dim small">Magic level</span>
            <input type="text" bind:value={setting.magic_level} maxlength={120} />
          </label>
        </div>
        <div class="row">
          <button class="new" type="submit" disabled={busy}>Save</button>
          <button class="ghost" type="button" onclick={() => (editingSetting = false)}>Cancel</button>
        </div>
      </form>
    {:else if world.rules}
      <p class="rules"><span class="dim small">Hard rules</span><br />{world.rules}</p>
    {/if}

    {#if pending}
      <section class="panel accent">
        <h2>{pending.preview.name || 'Untitled book'}</h2>
        <p class="dim small">
          {pending.preview.entries} entries · {pending.preview.constants} always on ·
          {pending.preview.keyed} with trigger words
          {#if pending.preview.disabled}· {pending.preview.disabled} switched off{/if}
        </p>
        <p class="small">
          They are added to <strong>{world.name}</strong>. Entries already here word for word are
          left alone.
        </p>
        {#if pending.preview.unacted.length}
          <p class="warn-box">{pending.preview.unacted.join(' ')}</p>
        {/if}
        <div class="row">
          <button class="new" disabled={busy} onclick={confirmImport}>Add to this world</button>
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

    <div class="section-head">
      <h2>Lore</h2>
      <div class="spacer"></div>
      <button class="new" disabled={busy} onclick={() => startEntry()}>+ Entry</button>
    </div>

    {#if open}
      <form
        class="panel accent"
        onsubmit={(e) => {
          e.preventDefault();
          saveEntry();
        }}
      >
        <label>
          <span class="dim small">Title</span>
          <input type="text" bind:value={draft.title} maxlength={200} placeholder="The drowned bell" />
        </label>
        <label>
          <span class="dim small">What Kai is told</span>
          <textarea rows="4" bind:value={draft.content}></textarea>
        </label>
        <label>
          <span class="dim small">Trigger words — commas between them</span>
          <input
            type="text"
            bind:value={draft.keys}
            placeholder="bell, wreck, tide"
            disabled={draft.constant}
          />
          <span class="hint dim small">
            {#if draft.constant}
              This one is always in the scene, so trigger words would do nothing.
            {:else}
              Leave it empty for background lore: it travels whenever there is room.
            {/if}
          </span>
        </label>
        <div class="checks">
          <label><input type="checkbox" bind:checked={draft.constant} /> Always in the scene</label>
          <label><input type="checkbox" bind:checked={draft.pinned} /> Pin to the top</label>
          <label><input type="checkbox" bind:checked={draft.enabled} /> Switched on</label>
        </div>
        <div class="row">
          <button class="new" type="submit" disabled={busy}>{draft.id === null ? 'Add' : 'Save'}</button>
          <button class="ghost" type="button" onclick={() => (open = false)}>Cancel</button>
        </div>
      </form>
    {/if}

    {#if entries.length === 0}
      <p class="dim small">
        Nothing here yet. An entry is one thing worth telling Kai about this place — a name, a rule,
        a piece of weather.
      </p>
    {:else}
      <ul class="lore">
        {#each entries as entry (entry.id)}
          <li class={entry.enabled ? '' : 'muted'}>
            <div class="row-top">
              <span class="title">{entry.title}</span>
              {#if entry.pinned}<span class="badge">pinned</span>{/if}
              {#if entry.constant}<span class="badge">always</span>{/if}
              {#if !entry.enabled}<span class="badge off">off</span>{/if}
              <div class="spacer"></div>
              <button
                class="tiny"
                disabled={busy}
                onclick={() => toggle(entry)}
                title={entry.enabled ? 'Switch off' : 'Switch on'}
              >
                {entry.enabled ? '◉' : '○'}
              </button>
              <button class="tiny" disabled={busy} onclick={() => startEntry(entry)}>Edit</button>
              <button
                class="tiny danger"
                disabled={busy}
                onclick={() => removeEntry(entry)}
              >
                {armed === `entry:${entry.id}` ? 'Sure?' : 'Delete'}
              </button>
            </div>
            {#if entry.keys.length}
              <ul class="keys">
                {#each entry.keys as key (key)}<li>{key}</li>{/each}
              </ul>
            {/if}
            {#if entry.content}
              <p class="content">{entry.content}</p>
            {/if}
            {#if entry.unmodelled.length}
              <p class="dim tiny-line">
                From the book, kept but not acted on: {entry.unmodelled.join(', ')}
              </p>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    <hr />
    <button class="ghost danger" disabled={busy} onclick={removeWorld}>
      {armed === `world:${world.id}` ? 'Delete this world and its lore?' : 'Delete world'}
    </button>
  {/if}
</div>

<style>
  .page {
    max-width: 680px;
    margin: 0 auto;
    padding: 24px 16px 64px;
    display: grid;
    gap: 14px;
  }
  header {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }
  h1 {
    margin: 0;
    font-size: 1.4rem;
  }
  .desc {
    margin: 6px 0 2px;
    font-family: var(--font-story);
    font-size: 0.92rem;
  }
  .head-text {
    min-width: 0;
  }
  .spacer {
    flex: 1;
  }
  .rules {
    margin: 0;
    font-size: 0.88rem;
    font-family: var(--font-story);
    border-left: 2px solid var(--border);
    padding-left: 10px;
  }
  .share {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 14px;
  }
  .panel {
    background: var(--bg-raised);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 14px 16px;
    display: grid;
    gap: 10px;
  }
  .accent {
    border-color: var(--accent);
  }
  .panel h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .checks {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    font-size: 0.85rem;
  }
  .checks label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  input[type='text'],
  textarea {
    padding: 8px 10px;
    font-size: 0.9rem;
    font-family: inherit;
  }
  .hint {
    font-size: 0.76rem;
  }
  .row {
    display: flex;
    gap: 8px;
  }
  .section-head {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 6px;
  }
  .section-head h2 {
    margin: 0;
    font-size: 1.05rem;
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
  .danger {
    color: var(--warn);
    border-color: var(--warn);
  }
  .tiny {
    background: transparent;
    border: none;
    color: var(--text-dim);
    font-size: 0.78rem;
    cursor: pointer;
    padding: 2px 4px;
  }
  .tiny:hover {
    color: var(--text);
  }
  .lore {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .lore li {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 10px 12px;
    display: grid;
    gap: 6px;
  }
  .muted {
    opacity: 0.55;
  }
  .row-top {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .title {
    font-weight: 600;
  }
  .badge {
    font-size: 0.66rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text-dim);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 1px 7px;
  }
  .badge.off {
    color: var(--warn);
    border-color: var(--warn);
  }
  .keys {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .keys li {
    font-size: 0.72rem;
    color: var(--text-dim);
    background: var(--bg-raised);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 1px 8px;
  }
  .content {
    margin: 0;
    font-family: var(--font-story);
    font-size: 0.9rem;
    white-space: pre-wrap;
  }
  .tiny-line {
    font-size: 0.72rem;
  }
  .warn-box {
    margin: 0;
    font-size: 0.82rem;
    color: var(--warn);
    border-left: 2px solid var(--warn);
    padding-left: 10px;
  }
  hr {
    border: none;
    border-top: 1px solid var(--border);
    margin: 10px 0 0;
  }
</style>
