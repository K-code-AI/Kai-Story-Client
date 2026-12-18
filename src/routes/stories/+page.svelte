<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import Picture from '#lib/Picture.svelte';
  import { api, ApiError, type StoryList, type StorySummary } from '#lib/api';
  import { authToken, currentUser } from '#lib/config';
  import { socket } from '#lib/ws';
  import NewStory from './NewStory.svelte';
  import PngStart from './PngStart.svelte';
  import GenerateStart from './GenerateStart.svelte';

  const connState = socket.state;

  let stories: StoryList = { items: [], total: 0 };
  let loading = true;
  let error = '';
  // '' | 'menu' | 'custom' | 'png' | 'gen' | 'new' — which way to start is shown.
  // One door, then a choice of doors: New story opens the menu, the menu
  // offers a PNG or a custom start, and a custom start is generated or written.
  let mode = '';

  onMount(() => {
    if (!$authToken) {
      goto('/');
      return;
    }
    socket.connect();
    load();
  });

  async function load() {
    loading = true;
    error = '';
    try {
      stories = await api.stories();
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Failed to load stories';
      if (e instanceof ApiError && e.status === 401) goto('/');
    } finally {
      loading = false;
    }
  }

  function opened(id: number) {
    goto(`/story/${id}`);
  }

  /** The shelf's way back: ask once, then erase — turns and memories with it. */
  async function remove(story: StorySummary) {
    if (!confirm(`Delete “${story.title}” for good? Every turn and memory goes with it.`)) return;
    error = '';
    try {
      await api.deleteStory(story.id);
      stories = { items: stories.items.filter((s) => s.id !== story.id), total: stories.total - 1 };
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'The story would not go.';
    }
  }

  /** The line a tile is picked by: where the story stopped, not when. */
  function where(story: StorySummary): string {
    const p = story.progress;
    if (!p || p.chapter === 0) return '';
    return `Continue Chapter ${p.chapter}${p.scene > 0 ? ` · Scene ${p.scene}` : ' · between scenes'}`;
  }
</script>

<div class="page">
  <header>
    <h1>Stories</h1>
    <span class="dot" data-open={$connState} title="Server connection"></span>
    <div class="spacer"></div>
    {#if mode === ''}
      <button class="new" onclick={() => (mode = 'menu')}>+ New story</button>
    {/if}
  </header>

  {#if mode === 'menu'}
    <div class="card menu">
      <h2>New story</h2>
      <button class="pick" onclick={() => (mode = 'png')}>
        <strong>Load a PNG</strong>
        <span class="dim small">A card from the deck carries the world in.</span>
      </button>
      <button class="pick" onclick={() => (mode = 'custom')}>
        <strong>Custom start</strong>
        <span class="dim small">No card — choose a way to begin from nothing.</span>
      </button>
    </div>
  {:else if mode === 'custom'}
    <div class="card menu">
      <h2>Custom start</h2>
      <button class="pick" onclick={() => (mode = 'gen')}>
        <strong>Help me generate one</strong>
        <span class="dim small">Answer a few questions and Kai invents the start.</span>
      </button>
      <button class="pick" onclick={() => (mode = 'new')}>
        <strong>Write one myself</strong>
        <span class="dim small">Title, premise and character, in your own words.</span>
      </button>
    </div>
  {:else if mode === 'png'}
    <PngStart
      onCreated={(id) => {
        mode = '';
        opened(id);
      }}
      onCancel={() => (mode = '')}
    />
  {:else if mode === 'gen'}
    <GenerateStart
      onCreated={(id) => {
        mode = '';
        opened(id);
      }}
      onCancel={() => (mode = '')}
    />
  {:else if mode === 'new'}
    <NewStory
      onCreated={(id) => {
        mode = '';
        opened(id);
      }}
      onCancel={() => (mode = '')}
    />
  {:else if loading}
    <p class="dim">Loading…</p>
  {:else if error}
    <p class="error-text">{error}</p>
    <button class="probe" onclick={load}>Retry</button>
  {:else if stories.total === 0}
    <div class="empty">
      <div class="empty-icon">✦</div>
      <p class="dim">No stories yet.</p>
      <p class="dim small">
        Tap <strong>New story</strong> to load a PNG card or begin from
        nothing. Signed in as <strong>{$currentUser?.username}</strong>.
      </p>
    </div>
  {:else}
    <ul>
      {#each stories.items as story (story.id)}
        <li>
          <button class="story-card" onclick={() => opened(story.id)}>
            {#if story.cover_image}
              <Picture ref={story.cover_image} name={story.title} alt={`${story.title} cover`} />
            {/if}
            <span class="story-title">{story.title}</span>
            {#if story.published}
              <span class="shared-flag" title="On the Discover shelf for everyone here">◈ shared</span>
            {/if}
            {#if story.last_line}
              <span class="story-line">{story.last_line}</span>
            {/if}
            {#if where(story)}
              <span class="story-where">{where(story)}</span>
            {/if}
            <span class="story-meta"
              >{new Date(story.updated_at).toLocaleDateString()} · {story.character_name ?? '—'}</span
            >
          </button>
          <button
            class="drop"
            title="Delete this story for good"
            aria-label={`Delete ${story.title}`}
            onclick={() => remove(story)}
            >✕</button
          >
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
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--fail);
  }
  .dot[data-open='open'] {
    background: var(--ok);
  }
  .dot[data-open='connecting'] {
    background: var(--warn);
  }
  .new {
    padding: 7px 14px;
    font-size: 0.9rem;
  }
  /* The menu is two whole-tile choices, not a row of buttons: each door says
     what is behind it before it is opened. */
  .menu {
    display: grid;
    gap: 10px;
    padding: 16px;
  }
  .menu h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  .pick {
    display: grid;
    gap: 3px;
    text-align: left;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 12px 14px;
    cursor: pointer;
  }
  .pick:hover {
    border-color: var(--accent);
  }
  .empty {
    text-align: center;
    padding: 64px 12px;
  }
  .empty-icon {
    font-size: 2.6rem;
    opacity: 0.6;
  }
  .small {
    font-size: 0.85rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 10px;
  }
  ul li {
    position: relative;
  }
  .drop {
    position: absolute;
    top: 8px;
    right: 8px;
    /* A corner glyph this quiet reads as decoration, and the shelf's only way
     * back went unseen. A real button: raised, bordered, tap-sized. */
    background: var(--bg-raised);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text-dim);
    font-size: 0.95rem;
    line-height: 1;
    padding: 7px 10px;
  }
  .drop:hover {
    color: var(--fail);
    border-color: var(--border);
  }
  .story-card {
    /* A cover is a strip, not a face: the tile only appears when there is art. */
    --pic-w: 100%;
    --pic-h: 104px;
    width: 100%;
    text-align: left;
    background: var(--bg-raised);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 14px 16px;
    display: grid;
    gap: 4px;
    cursor: pointer;
    /* The shared flag is pinned to the tile, so the tile has to be the thing
       it is pinned to. */
    position: relative;
  }
  .story-card:hover {
    border-color: var(--accent);
  }
  .story-title {
    font-weight: 600;
  }
  /* A tile that is out there should say so where the player looks at their own
     stories, not only on the screen that shares it. */
  .shared-flag {
    position: absolute;
    top: 8px;
    right: 8px;
    font-size: 0.62rem;
    letter-spacing: 0.04em;
    padding: 2px 7px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--bg) 72%, transparent);
    color: var(--text-dim);
  }
  .story-line {
    color: var(--text-dim);
    font-size: 0.88rem;
    font-family: var(--font-story);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .story-where {
    color: var(--accent);
    font-size: 0.75rem;
  }
  .story-meta {
    color: var(--text-dim);
    font-size: 0.75rem;
  }
  .probe {
    background: transparent;
    border: 1px dashed var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 8px 14px;
  }
</style>
