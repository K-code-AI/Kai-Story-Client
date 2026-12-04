<script lang="ts">
  import { goto } from '$app/navigation';
  import Picture from '#lib/Picture.svelte';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import {
    api,
    ApiError,
    downloadCard,
    type Character,
    type ExportFormat
  } from '#lib/api';

  let person: Character | null = null;
  let loading = true;
  let error = '';
  let exporting: ExportFormat | null = null;
  let sharing = false;
  let note = '';

  /** The card fields a person reads first, in the order a card lists them. */
  const sections = [
    { key: 'summary', label: 'Description' },
    { key: 'personality', label: 'Personality' },
    { key: 'appearance', label: 'Appearance' },
    { key: 'greeting', label: 'First message' },
    { key: 'example_dialogs', label: 'Example dialogue' }
  ] as const;

  $: id = Number(page.params.id);

  onMount(load);

  async function load() {
    loading = true;
    error = '';
    try {
      person = await api.character(id);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Failed to load this character';
      if (e instanceof ApiError && e.status === 401) goto('/');
    } finally {
      loading = false;
    }
  }

  async function exportAs(format: ExportFormat) {
    if (!person) return;
    exporting = format;
    error = '';
    try {
      await downloadCard(person.id, format);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Export failed';
    } finally {
      exporting = null;
    }
  }

  async function toggleShare() {
    if (!person) return;
    sharing = true;
    note = '';
    error = '';
    try {
      const res = person.published
        ? await api.unpublishCharacter(person.id)
        : await api.publishCharacter(person.id);
      // The Server says what shared rather than this file paraphrasing it, so
      // the two can never disagree about what a tap exposed.
      note = res.message;
      person = { ...person, published: res.published, published_at: res.published_at };
    } catch (e) {
      note = '';
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
    } finally {
      sharing = false;
    }
  }

  async function remove() {
    if (!person || !confirm(`Remove ${person.name} from the cast? Stories already told stay.`)) {
      return;
    }
    try {
      await api.deleteCharacter(person.id);
      goto('/characters');
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Delete failed';
    }
  }

  function label(source: string): string {
    if (source === 'manual') return 'written here';
    if (source === 'json') return 'JSON card';
    return `Card ${source.replace('card_v', 'V')}`;
  }
</script>

<div class="page">
  <header>
    <a class="back" href="/characters">← Cast</a>
    <div class="spacer"></div>
    {#if person}
      <button class="ghost" onclick={remove}>Remove</button>
    {/if}
  </header>

  {#if loading}
    <p class="dim">Loading…</p>
  {:else if error && !person}
    <p class="error-text">{error}</p>
    <button class="probe" onclick={load}>Retry</button>
  {:else if person}
    <div class="head">
      <Picture ref={person.portrait_ref} name={person.name} />
      <div class="head-body">
        <h1>{person.name}</h1>
        <p class="dim small">
          {label(person.source)}
          {#if !person.portrait_ref}· no portrait yet{/if}
        </p>
        {#if person.origin}
          <p class="dim tiny">
            Added from {person.origin.creator ?? 'a shared card'} — “{person.origin.name}”.
            This copy is yours to change.
          </p>
        {/if}
        {#if person.tags.length}
          <ul class="tags">
            {#each person.tags as tag (tag)}<li>{tag}</li>{/each}
          </ul>
        {/if}
      </div>
    </div>

    <div class="share">
      <button class="ghost" onclick={toggleShare} disabled={sharing}>
        {sharing ? '…' : person.published ? 'Take it off the shelf' : 'Share this character'}
      </button>
      {#if note}
        <span class="dim">{note}</span>
      {:else if person.published}
        <span class="dim">
          Out since
          {person.published_at ? new Date(person.published_at).toLocaleDateString() : 'somewhen'}
        </span>
      {:else}
        <span class="dim">The card goes whole, with your name on it.</span>
      {/if}
    </div>

    {#if error}
      <p class="error-text">{error}</p>
    {/if}

    {#if Object.keys(person.stats).length > 0}
      <section>
        <h2>Stats</h2>
        <dl class="stats">
          {#each Object.entries(person.stats) as [key, value] (key)}
            <dt>{key}</dt>
            <dd>{value}</dd>
          {/each}
        </dl>
        <p class="dim tiny">
          Numbers here are what the story's rules last agreed on. A check asks the dice; it never
          reads a wish.
        </p>
      </section>
    {/if}

    {#each sections as section (section.key)}
      {@const text = person[section.key]}
      {#if text}
        <section>
          <h2>{section.label}</h2>
          <p class="body">{text}</p>
        </section>
      {/if}
    {/each}

    <section>
      <h2>Take this card out</h2>
      <p class="dim small">
        Exports carry every field the Server holds, including what came in on the original card and
        has no Kai column of its own.
      </p>
      <div class="row">
        <button class="new" disabled={exporting !== null} onclick={() => exportAs('png-card-v3')}>
          {exporting === 'png-card-v3' ? 'Writing…' : 'PNG · Card V3'}
        </button>
        <button class="ghost" disabled={exporting !== null} onclick={() => exportAs('png-card-v2')}>
          {exporting === 'png-card-v2' ? 'Writing…' : 'PNG · Card V2'}
        </button>
        <button class="ghost" disabled={exporting !== null} onclick={() => exportAs('json')}>
          {exporting === 'json' ? 'Writing…' : 'JSON'}
        </button>
      </div>
    </section>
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
  .back {
    color: var(--text-dim);
    font-size: 0.9rem;
  }
  .spacer {
    flex: 1;
  }
  .head {
    display: flex;
    gap: 14px;
    align-items: flex-start;
    --pic-w: 64px;
    --pic-h: 64px;
    --pic-radius: 10px;
    --pic-letter: 1.5rem;
  }
  .head-body {
    min-width: 0;
  }
  h1 {
    margin: 0 0 2px;
    font-size: 1.35rem;
  }
  h2 {
    margin: 0 0 6px;
    font-size: 0.76rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-dim);
  }
  section {
    margin-top: 22px;
  }
  .body {
    margin: 0;
    font-family: var(--font-story);
    font-size: 0.95rem;
    line-height: 1.55;
    white-space: pre-wrap;
  }
  .small {
    font-size: 0.82rem;
  }
  .tiny {
    font-size: 0.74rem;
    margin-top: 8px;
  }
  .tags {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0;
    margin: 8px 0 0;
  }
  .tags li {
    font-size: 0.72rem;
    color: var(--text-dim);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 2px 8px;
  }
  .stats {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 14px;
    margin: 0;
  }
  .stats dt {
    color: var(--text-dim);
    font-size: 0.85rem;
  }
  .stats dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
    font-size: 0.85rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .share {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    margin-top: 18px;
  }
  .share .dim {
    font-size: 0.78rem;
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
  .probe {
    background: transparent;
    border: 1px dashed var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 8px 14px;
  }
</style>
