<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import Picture from '#lib/Picture.svelte';
  import { api, ApiError, type DiscoverItem, type DiscoverList } from '#lib/api';
  import { authToken } from '#lib/config';

  let shelf = $state<DiscoverList>({ items: [], total: 0, genres: [] });
  let genre = $state('');
  let q = $state('');
  let sort = $state<'recent' | 'turns'>('recent');
  let loading = $state(true);
  let error = $state('');
  /** The tile whose "start" is in flight, so a double tap is one story. */
  let starting = $state<number | null>(null);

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
      shelf = await api.discover({
        genre: genre || undefined,
        q: q.trim() || undefined,
        sort
      });
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
      if (e instanceof ApiError && e.status === 401) goto('/');
    } finally {
      loading = false;
    }
  }

  /** A chip is a decision, not a keystroke: tapping it reads the shelf again. */
  function pick(name: string) {
    genre = genre === name ? '' : name;
    load();
  }

  function search(e: SubmitEvent) {
    e.preventDefault();
    load();
  }

  async function start(item: DiscoverItem) {
    if (starting !== null) return;
    starting = item.id;
    error = '';
    try {
      const res = await api.startFromShared(item.id);
      goto(`/story/${res.story.id}`);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
      starting = null;
    }
  }

  function when(iso: string | null): string {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString();
  }
</script>

<div class="page">
  <header>
    <h1>Discover</h1>
  </header>

  <p class="dim lede">
    Stories people on this server chose to share. What is shared is the card — the
    title, the premise, the genre, the cover — and starting one writes a telling of
    your own.
  </p>

  <form class="filters" onsubmit={search}>
    <input
      class="search"
      type="search"
      placeholder="Search titles and premises"
      bind:value={q}
      aria-label="Search shared stories"
    />
    <button class="go" type="submit">Search</button>
    <div class="spacer"></div>
    <select bind:value={sort} onchange={load} aria-label="Sort the shelf">
      <option value="recent">Newest shared</option>
      <option value="turns">Deepest</option>
    </select>
  </form>

  {#if shelf.genres.length > 0}
    <div class="chips">
      <button class="chip" class:on={!genre} onclick={() => pick('')}>All</button>
      {#each shelf.genres as g (g.genre)}
        <button class="chip" class:on={genre === g.genre} onclick={() => pick(g.genre)}>
          {g.genre} <span class="count">{g.count}</span>
        </button>
      {/each}
    </div>
  {/if}

  {#if error}
    <p class="error-text">{error}</p>
  {/if}

  {#if loading}
    <p class="dim">Loading…</p>
  {:else if shelf.items.length === 0}
    <div class="empty">
      <div class="empty-icon">◈</div>
      <p class="dim">
        {q || genre
          ? 'Nothing on the shelf matches that.'
          : 'Nothing is shared yet. Open one of your stories and press Share.'}
      </p>
    </div>
  {:else}
    <ul>
      {#each shelf.items as item (item.id)}
        <li>
          <article class="tile">
            <div class="cover">
              {#if item.cover_image}
                <Picture ref={item.cover_image} name={item.title} alt={`${item.title} cover`} />
              {:else}
                <span class="letter" aria-hidden="true">{item.title.slice(0, 1)}</span>
              {/if}
            </div>
            <h2>{item.title}</h2>
            <p class="by">
              {item.creator}
              {#if item.mine}<em>yours</em>{/if}
              · {item.turns} {item.turns === 1 ? 'turn' : 'turns'}
              {#if item.published_at}· {when(item.published_at)}{/if}
            </p>
            {#if item.premise}
              <p class="premise">{item.premise}</p>
            {/if}
            {#if item.tags.length}
              <p class="tags">{item.tags.join(' · ')}</p>
            {/if}
            <button class="start" onclick={() => start(item)} disabled={starting !== null}>
              {starting === item.id ? 'Starting…' : item.mine ? 'Play your copy' : 'Start this telling'}
            </button>
          </article>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .page {
    max-width: 900px;
    margin: 0 auto;
    padding: 24px 16px 64px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 6px;
  }
  h1 {
    margin: 0;
    font-size: 1.3rem;
  }
  .lede {
    margin: 0 0 14px;
    font-size: 0.85rem;
    max-width: 62ch;
  }
  .filters {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }
  .search {
    flex: 1 1 200px;
    font: inherit;
    font-size: 0.85rem;
    padding: 7px 10px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: transparent;
    color: inherit;
  }
  .go {
    font: inherit;
    font-size: 0.8rem;
    padding: 7px 12px;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .spacer {
    flex: 1;
  }
  select {
    font: inherit;
    font-size: 0.8rem;
    padding: 6px 8px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: transparent;
    color: inherit;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 16px;
  }
  .chip {
    font: inherit;
    font-size: 0.75rem;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .chip.on {
    border-color: var(--accent);
    color: var(--accent);
  }
  .count {
    opacity: 0.6;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 14px;
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 6px;
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 10px;
    height: 100%;
  }
  .cover {
    aspect-ratio: 1216 / 704;
    border-radius: 10px;
    overflow: hidden;
    background: var(--bg-raised);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .letter {
    font-size: 2.4rem;
    opacity: 0.35;
  }
  h2 {
    margin: 0;
    font-size: 0.98rem;
  }
  .by {
    margin: 0;
    font-size: 0.74rem;
    color: var(--text-dim);
  }
  .premise {
    margin: 0;
    font-size: 0.82rem;
    /* A card is a pitch, not a page: three lines is what a tile can hold. */
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .tags {
    margin: 0;
    font-size: 0.72rem;
    color: var(--text-dim);
  }
  .start {
    margin-top: auto;
    font: inherit;
    font-size: 0.8rem;
    padding: 7px 10px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .start:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .empty {
    text-align: center;
    padding: 48px 0;
  }
  .empty-icon {
    font-size: 1.6rem;
    opacity: 0.4;
  }
  .dim {
    color: var(--text-dim);
  }
</style>
