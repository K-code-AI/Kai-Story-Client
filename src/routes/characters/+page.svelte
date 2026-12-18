<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import {
    api,
    ApiError,
    fileToBase64,
    type Character,
    type ImportPreview
  } from '#lib/api';
  import Picture from '#lib/Picture.svelte';
  import { authToken } from '#lib/config';

  /** The Server refuses a PNG bigger than this, so say so before reading it. */
  const MAX_CARD_BYTES = 32 * 1024 * 1024;

  let characters: Character[] = [];
  let loading = true;
  let error = '';
  let busy = false;
  let pending: ImportPreview | null = null;
  let picker: HTMLInputElement;
  // What the player says the card is, once they have said otherwise; empty
  // keeps the detection.
  let override: '' | 'character' | 'scenario' = '';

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
      characters = (await api.characters()).characters;
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Failed to load characters';
      if (e instanceof ApiError && e.status === 401) goto('/');
    } finally {
      loading = false;
    }
  }

  async function onPick() {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    error = '';
    override = '';
    busy = true;
    if (file.size > MAX_CARD_BYTES) {
      error = `${file.name} is bigger than the 32 MB a card file can be.`;
      busy = false;
      return;
    }
    try {
      pending = await api.importCard(await fileToBase64(file), file.name);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'That file could not be read as a card';
    } finally {
      busy = false;
    }
  }

  async function confirm(force: boolean) {
    if (!pending) return;
    busy = true;
    error = '';
    try {
      const created = await api.confirmImport(pending.token, force, override || undefined);
      pending = null;
      await load();
      // A world card is not a cast member: it lands on the Worlds shelf.
      goto(created.kind === 'scenario' ? `/worlds/${created.id}` : `/characters/${created.id}`);
    } catch (e) {
      // A preview is single-use: if the Server dropped it, the file goes again.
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

  function label(source: string): string {
    if (source === 'manual') return 'written here';
    if (source === 'json') return 'JSON import';
    // Not "Card Shared": the mark that matters is that this one arrived from
    // somebody else's card, which is why it can be edited without anyone's say.
    if (source === 'shared') return 'from the shelf';
    return `Card ${source.replace('card_v', 'V')}`;
  }
</script>

<div class="page">
  <header>
    <h1>Cast</h1>
    <div class="spacer"></div>
    <button class="new" disabled={busy} onclick={() => picker.click()}>
      {busy ? 'Reading…' : '+ Import card'}
    </button>
    <a class="ghost folder" href="/import">Whole folder</a>
    <input bind:this={picker} type="file" accept=".png,.json,image/png" hidden onchange={onPick} />
  </header>

  {#if pending}
    <section class="preview">
      <h2>{pending.preview.name || 'Untitled character'}</h2>
      <p class="detected">
        This was detected as:
        <strong>{(override || pending.preview.kind) === 'scenario' ? 'a Scenario / World' : 'a Character'}</strong>
        {#if override && override !== pending.preview.kind}
          <span class="dim">(your choice — it was detected as {pending.preview.kind})</span>
        {/if}
      </p>
      <div class="kind-choice" role="radiogroup" aria-label="What the card is">
        <button
          type="button"
          class={ (override || pending.preview.kind) === 'character' ? 'on' : ''}
          onclick={() => (override = 'character')}
        >Character</button>
        <button
          type="button"
          class={ (override || pending.preview.kind) === 'scenario' ? 'on' : ''}
          onclick={() => (override = 'scenario')}
        >Scenario / World</button>
      </div>
      {#if (override || pending.preview.kind) === 'scenario'}
        <p class="warn-box">
          Scenario card — this is a world to play in, not a person. It lands on
          the Worlds shelf, and a story can be started in it.
        </p>
      {/if}
      <p class="dim small">
        {pending.preview.spec}
        {#if pending.preview.creator}· by {pending.preview.creator}{/if}
        {#if pending.preview.character_version}· v{pending.preview.character_version}{/if}
      </p>

      {#if pending.preview.summary}
        <p class="body">{pending.preview.summary}</p>
      {:else}
        <p class="dim small italic">This card carries no description.</p>
      {/if}

      {#if pending.preview.tags.length}
        <ul class="tags">
          {#each pending.preview.tags as tag (tag)}<li>{tag}</li>{/each}
        </ul>
      {/if}

      {#if pending.preview.unacted.length}
        <p class="warn-box">
          Kai has nowhere to put: {pending.preview.unacted.join(', ')}. The card keeps them and
          they come back on export, but they will not shape the story.
        </p>
      {/if}

      {#if pending.is_duplicate}
        <p class="warn-box">
          {pending.duplicate_of?.name ?? 'This character'} from this exact card is already in the
          library. Importing again adds a second copy.
        </p>
      {/if}

      <div class="row">
        <button class="new" disabled={busy} onclick={() => confirm(pending?.is_duplicate ?? false)}>
          {(override || pending?.preview.kind) === 'scenario' ? 'Make it a world' : 'Add to cast'}
        </button>
        <button class="ghost" disabled={busy} onclick={() => (pending = null)}>Cancel</button>
      </div>
    </section>
  {/if}

  {#if loading}
    <p class="dim">Loading…</p>
  {:else if error}
    <p class="error-text">{error}</p>
    <button class="probe" onclick={load}>Retry</button>
  {:else if characters.length === 0 && !pending}
    <div class="empty">
      <div class="empty-icon">❖</div>
      <p class="dim">No characters yet.</p>
      <p class="dim small">
        Import a PNG Card (V2 or V3) or a standalone JSON card, and it lands here with its fields
        intact.
      </p>
    </div>
  {:else}
    <ul>
      {#each characters as person (person.id)}
        <li>
          <button class="cast-card" onclick={() => goto(`/characters/${person.id}`)}>
            <Picture ref={person.portrait_ref} name={person.name} />
            <span class="cast-body">
              <span class="cast-name"
                >{person.name}{#if person.published}<span class="mark" title="On the shared shelf"
                    > ◈</span
                  >{/if}</span
                >
              {#if person.summary}
                <span class="cast-line">{person.summary.slice(0, 140)}</span>
              {/if}
              <span class="cast-meta"
                >{label(person.source)} · {new Date(person.updated_at).toLocaleDateString()}</span
              >
            </span>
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

  .preview {
    background: var(--bg-raised);
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    padding: 14px 16px;
    display: grid;
    gap: 8px;
    margin-bottom: 18px;
  }
  .preview h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  .body {
    margin: 0;
    font-family: var(--font-story);
    font-size: 0.92rem;
    color: var(--text);
  }
  .italic {
    font-style: italic;
  }
  .small {
    font-size: 0.82rem;
  }
  .tags {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0;
    margin: 0;
  }
  .tags li {
    font-size: 0.72rem;
    color: var(--text-dim);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 2px 8px;
  }
  .warn-box {
    margin: 0;
    font-size: 0.82rem;
    color: var(--warn);
    border-left: 2px solid var(--warn);
    padding-left: 10px;
  }
  .mark {
    color: var(--accent);
    font-size: 0.72rem;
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
  .cast-card {
    width: 100%;
    text-align: left;
    background: var(--bg-raised);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 12px 14px;
    display: flex;
    gap: 12px;
    cursor: pointer;
  }
  .cast-card:hover {
    border-color: var(--accent);
  }
  .cast-body {
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .cast-name {
    font-weight: 600;
  }
  .cast-line {
    color: var(--text-dim);
    font-size: 0.85rem;
    font-family: var(--font-story);
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .cast-meta {
    color: var(--text-dim);
    font-size: 0.72rem;
  }
  .probe {
    background: transparent;
    border: 1px dashed var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 8px 14px;
  }
  .detected {
    margin: 4px 0;
    font-size: 0.9rem;
  }
  .kind-choice {
    display: flex;
    gap: 8px;
    margin: 6px 0 10px;
  }
  .kind-choice button {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 6px 12px;
    font-size: 0.82rem;
  }
  .kind-choice button.on {
    border-color: var(--accent, currentColor);
    color: var(--text);
  }
</style>
