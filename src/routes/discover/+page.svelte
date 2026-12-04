<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import Picture from '#lib/Picture.svelte';
  import {
    api,
    ApiError,
    type CharacterShelf,
    type CharacterTile,
    type DiscoverItem,
    type DiscoverList,
    type SharedCharacterCard,
    type SharedWorld,
    type WorldShelf,
    type WorldTile
  } from '#lib/api';
  import { authToken } from '#lib/config';

  /**
   * Three shelves, one page. A story, a character and a setting are all things
   * somebody chose to show, and the row of tiles looks the same from across the
   * room — what differs is what a tap does: one starts a telling, the other two
   * copy something into your library. A setting is the largest of the three, so
   * its tile leads with how much lore is behind the name and its panel scrolls.
   */
  let kind = $state<'stories' | 'characters' | 'worlds'>('stories');
  let shelf = $state<DiscoverList>({ items: [], total: 0, genres: [] });
  let cast = $state<CharacterShelf>({ items: [], total: 0, tags: [] });
  let places = $state<WorldShelf>({ items: [], total: 0, tags: [] });
  let genre = $state('');
  let tag = $state('');
  let q = $state('');
  let sort = $state<'recent' | 'turns' | 'updated' | 'entries'>('recent');
  let loading = $state(true);
  let error = $state('');
  /** The tile whose "start" is in flight, so a double tap is one story. */
  let starting = $state<number | null>(null);
  /** The character tile opened to read its card, and the ones already added. */
  let reading = $state<number | null>(null);
  let card = $state<SharedCharacterCard | null>(null);
  let addedIds = $state<number[]>([]);
  let adding = $state<number | null>(null);
  /** The same two moves on a setting, kept apart from a character's by name:
   * an id 7 is a card and a world at once, and "in your library" would be a lie.
   */
  let readingWorld = $state<number | null>(null);
  let setting = $state<SharedWorld | null>(null);
  let addedWorldIds = $state<number[]>([]);
  let addingWorld = $state<number | null>(null);
  /** What the Server said after the last card came in, in its words. */
  let notice = $state('');

  onMount(() => {
    if (!$authToken) {
      goto('/');
      return;
    }
    load();
  });

  function switchTo(next: 'stories' | 'characters' | 'worlds') {
    if (kind === next) return;
    kind = next;
    // `turns` is a story sort and `entries` a world one. Leaving either set
    // would ask a shelf for a column it does not have and read back an error
    // nobody could explain.
    sort = 'recent';
    genre = '';
    tag = '';
    reading = null;
    card = null;
    readingWorld = null;
    setting = null;
    load();
  }

  async function load() {
    loading = true;
    error = '';
    try {
      if (kind === 'stories') {
        shelf = await api.discover({
          genre: genre || undefined,
          q: q.trim() || undefined,
          sort
        });
      } else if (kind === 'characters') {
        cast = await api.discoverCharacters({
          tag: tag || undefined,
          q: q.trim() || undefined,
          sort
        });
      } else {
        places = await api.discoverWorlds({
          tag: tag || undefined,
          q: q.trim() || undefined,
          sort
        });
      }
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
      if (e instanceof ApiError && e.status === 401) goto('/');
    } finally {
      loading = false;
    }
  }

  /** A chip is a decision, not a keystroke: tapping it reads the shelf again. */
  function pick(name: string) {
    if (kind === 'stories') {
      genre = genre === name ? '' : name;
    } else {
      // Characters and worlds are both tagged, so one line of code and one row
      // of chips serve both.
      tag = tag === name ? '' : name;
    }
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

  /** Open a card to read before deciding. The tile is a line; this is the card. */
  async function openCard(item: CharacterTile) {
    error = '';
    if (reading === item.id) {
      reading = null;
      card = null;
      return;
    }
    reading = item.id;
    card = null;
    try {
      card = await api.sharedCharacter(item.id);
      if (card.added && !addedIds.includes(item.id)) addedIds = [...addedIds, item.id];
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
      reading = null;
    }
  }

  async function invite(item: CharacterTile) {
    if (adding !== null) return;
    adding = item.id;
    error = '';
    try {
      const res = await api.addSharedCharacter(item.id);
      addedIds = [...addedIds, item.id];
      if (reading === item.id && card) card = { ...card, added: true };
      notice = res.message;
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
    } finally {
      adding = null;
    }
  }

  /** Open a setting to read the rules and the book before deciding. */
  async function openSetting(item: WorldTile) {
    error = '';
    if (readingWorld === item.id) {
      readingWorld = null;
      setting = null;
      return;
    }
    readingWorld = item.id;
    setting = null;
    try {
      setting = await api.sharedWorld(item.id);
      if (setting.added && !addedWorldIds.includes(item.id)) {
        addedWorldIds = [...addedWorldIds, item.id];
      }
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
      readingWorld = null;
    }
  }

  async function adopt(item: WorldTile) {
    if (addingWorld !== null) return;
    addingWorld = item.id;
    error = '';
    try {
      const res = await api.addSharedWorld(item.id);
      addedWorldIds = [...addedWorldIds, item.id];
      if (readingWorld === item.id && setting) setting = { ...setting, added: true };
      notice = res.message;
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
    } finally {
      addingWorld = null;
    }
  }

  function when(iso: string | null): string {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString();
  }

  const chips = $derived(
    kind === 'stories'
      ? shelf.genres.map((g) => ({ name: g.genre, count: g.count }))
      : kind === 'characters'
        ? cast.tags.map((t) => ({ name: t.tag, count: t.count }))
        : places.tags.map((t) => ({ name: t.tag, count: t.count }))
  );
  const picked = $derived(kind === 'stories' ? genre : tag);
</script>

<div class="page">
  <header>
    <h1>Discover</h1>
    <div class="tabs">
      <button class="tab" class:on={kind === 'stories'} onclick={() => switchTo('stories')}>
        Stories
      </button>
      <button
        class="tab"
        class:on={kind === 'characters'}
        onclick={() => switchTo('characters')}
      >
        Characters
      </button>
      <button class="tab" class:on={kind === 'worlds'} onclick={() => switchTo('worlds')}>
        Worlds
      </button>
    </div>
  </header>

  <p class="dim lede">
    {#if kind === 'stories'}
      Stories people on this server chose to share. What is shared is the card — the
      title, the premise, the genre, the cover — and starting one writes a telling of
      your own.
    {:else if kind === 'characters'}
      Characters people on this server chose to share. A character is a card, so the
      card comes whole; adding one copies her into your library, where you can edit
      her and she stays yours even if the card comes down.
    {:else}
      Settings people on this server chose to share. A world has no pages, so the
      whole thing comes — the rules, the level of tech and magic, and every lore
      entry with the words that bring it up. Adding one copies the book into your
      library, where the entries are yours to rewrite and they stay after the
      original comes down.
    {/if}
  </p>

  <form class="filters" onsubmit={search}>
    <input
      class="search"
      type="search"
      placeholder={kind === 'stories'
        ? 'Search titles and premises'
        : kind === 'characters'
          ? 'Search names and lines'
          : 'Search names and descriptions'}
      bind:value={q}
      aria-label={kind === 'stories'
        ? 'Search shared stories'
        : kind === 'characters'
          ? 'Search shared characters'
          : 'Search shared worlds'}
    />
    <button class="go" type="submit">Search</button>
    <div class="spacer"></div>
    <select bind:value={sort} onchange={load} aria-label="Sort the shelf">
      <option value="recent">Newest shared</option>
      {#if kind === 'stories'}
        <option value="turns">Deepest</option>
      {:else if kind === 'characters'}
        <option value="updated">Recently edited</option>
      {:else}
        <option value="entries">Most lore</option>
      {/if}
    </select>
  </form>

  {#if chips.length > 0}
    <div class="chips">
      <button class="chip" class:on={!picked} onclick={() => pick('')}>All</button>
      {#each chips as c (c.name)}
        <button class="chip" class:on={picked === c.name} onclick={() => pick(c.name)}>
          {c.name} <span class="count">{c.count}</span>
        </button>
      {/each}
    </div>
  {/if}

  {#if error}
    <p class="error-text">{error}</p>
  {/if}
  {#if notice}
    <p class="dim notice">{notice}</p>
  {/if}

  {#if loading}
    <p class="dim">Loading…</p>
  {:else if kind === 'stories'}
    {#if shelf.items.length === 0}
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
  {:else if kind === 'characters'}
    {#if cast.items.length === 0}
      <div class="empty">
        <div class="empty-icon">❖</div>
        <p class="dim">
          {q || tag
            ? 'No shared character matches that.'
            : 'Nobody has shared a character yet. Open one of yours and press Share.'}
        </p>
      </div>
    {:else}
      <ul>
        {#each cast.items as item (item.id)}
          <li>
            <article class="tile">
              <div class="cover">
                {#if item.portrait}
                  <Picture ref={item.portrait} name={item.name} alt={`${item.name} portrait`} />
                {:else}
                  <span class="letter" aria-hidden="true">{item.name.slice(0, 1)}</span>
                {/if}
              </div>
              <h2>{item.name}</h2>
              <p class="by">
                {item.creator}
                {#if item.mine}<em>yours</em>{/if}
                {#if item.published_at}· {when(item.published_at)}{/if}
              </p>
              {#if item.summary}
                <p class="premise">{item.summary}</p>
              {/if}
              {#if item.tags.length}
                <p class="tags">{item.tags.join(' · ')}</p>
              {/if}

              {#if reading === item.id}
                {#if card}
                  <div class="card">
                    {#if card.personality}
                      <p><span class="label">Who they are</span>{card.personality}</p>
                    {/if}
                    {#if card.appearance}
                      <p><span class="label">How they look</span>{card.appearance}</p>
                    {/if}
                    {#if card.greeting}
                      <p class="greeting"><span class="label">Opens with</span>“{card.greeting}”</p>
                    {/if}
                    {#if card.example_dialogs}
                      <pre class="lines">{card.example_dialogs}</pre>
                    {/if}
                    {#if Object.keys(card.stats).length}
                      <p class="tags">
                        {Object.entries(card.stats)
                          .map(([k, v]) => `${k} ${v}`)
                          .join(' · ')}
                      </p>
                    {/if}
                  </div>
                {:else}
                  <p class="dim small">Reading the card…</p>
                {/if}
              {/if}

              <div class="row">
                <button class="start ghost" onclick={() => openCard(item)}>
                  {reading === item.id ? 'Close the card' : 'Read the card'}
                </button>
                {#if item.mine}
                  <button class="start" onclick={() => goto(`/characters/${item.id}`)}>
                    Open yours
                  </button>
                {:else}
                  <button
                    class="start"
                    onclick={() => invite(item)}
                    disabled={adding !== null || addedIds.includes(item.id)}
                  >
                    {adding === item.id
                      ? 'Adding…'
                      : addedIds.includes(item.id)
                        ? 'In your cast'
                        : 'Add to my cast'}
                  </button>
                {/if}
              </div>
            </article>
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    {#if places.items.length === 0}
      <div class="empty">
        <div class="empty-icon">✦</div>
        <p class="dim">
          {q || tag
            ? 'No shared setting matches that.'
            : 'Nobody has shared a setting yet. Open one of yours and press Share.'}
        </p>
      </div>
    {:else}
      <ul>
        {#each places.items as item (item.id)}
          <li>
            <article class="tile">
              <div class="cover">
                <span class="letter" aria-hidden="true">{item.name.slice(0, 1)}</span>
              </div>
              <h2>{item.name}</h2>
              <p class="by">
                {item.creator}
                {#if item.mine}<em>yours</em>{/if}
                <!-- The size of the book is the one number worth a tile: it tells
                     a three-line place from somebody's campaign before you commit
                     an evening to it. -->
                · {item.entries} {item.entries === 1 ? 'lore entry' : 'lore entries'}
                {#if item.published_at}· {when(item.published_at)}{/if}
              </p>
              {#if item.summary}
                <p class="premise">{item.summary}</p>
              {/if}
              {#if item.tags.length}
                <p class="tags">{item.tags.join(' · ')}</p>
              {/if}

              {#if readingWorld === item.id}
                {#if setting}
                  <div class="card">
                    {#if setting.rules}
                      <p><span class="label">Rules</span>{setting.rules}</p>
                    {/if}
                    {#if setting.tech_level || setting.magic_level}
                      <p class="tags">
                        {[setting.tech_level, setting.magic_level]
                          .filter((x) => x)
                          .join(' · ')}
                      </p>
                    {/if}
                    {#if setting.entries.length}
                      <ul class="entries">
                        {#each setting.entries as entry, i (i)}
                          <li>
                            <span class="title">{entry.title}</span>
                            {#if entry.keys.length}
                              <span class="keys">{entry.keys.join(', ')}</span>
                            {/if}
                            {#if !entry.enabled}<span class="off">switched off</span>{/if}
                            {#if entry.constant}<span class="off">always</span>{/if}
                          </li>
                        {/each}
                      </ul>
                    {:else}
                      <p class="dim small">No lore entries — rules only.</p>
                    {/if}
                  </div>
                {:else}
                  <p class="dim small">Reading the setting…</p>
                {/if}
              {/if}

              <div class="row">
                <button class="start ghost" onclick={() => openSetting(item)}>
                  {readingWorld === item.id ? 'Close the setting' : 'Read the setting'}
                </button>
                {#if item.mine}
                  <button class="start" onclick={() => goto(`/worlds/${item.id}`)}>
                    Open yours
                  </button>
                {:else}
                  <button
                    class="start"
                    onclick={() => adopt(item)}
                    disabled={addingWorld !== null || addedWorldIds.includes(item.id)}
                  >
                    {addingWorld === item.id
                      ? 'Adding…'
                      : addedWorldIds.includes(item.id)
                        ? 'In your library'
                        : 'Add to my library'}
                  </button>
                {/if}
              </div>
            </article>
          </li>
        {/each}
      </ul>
    {/if}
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
  .tabs {
    display: flex;
    gap: 4px;
    margin-left: auto;
  }
  .tab {
    font: inherit;
    font-size: 0.78rem;
    padding: 5px 11px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .tab.on {
    border-color: var(--accent);
    color: var(--accent);
  }
  .lede {
    margin: 0 0 14px;
    font-size: 0.85rem;
    max-width: 62ch;
  }
  .notice {
    margin: 6px 0 0;
    font-size: 0.8rem;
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
  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    border-top: 1px solid var(--border);
    padding-top: 8px;
    font-size: 0.8rem;
  }
  .card p {
    margin: 0;
  }
  .label {
    display: block;
    font-size: 0.68rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text-dim);
  }
  .greeting {
    font-family: var(--font-story);
  }
  .lines {
    margin: 0;
    padding: 8px;
    border-radius: 8px;
    background: var(--bg-raised);
    font-size: 0.72rem;
    white-space: pre-wrap;
    max-height: 160px;
    overflow: auto;
  }
  .row {
    margin-top: auto;
    display: flex;
    gap: 6px;
  }
  .start {
    font: inherit;
    font-size: 0.8rem;
    padding: 7px 10px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .start.ghost {
    color: var(--text-dim);
  }
  .start:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .small {
    font-size: 0.75rem;
  }
  .entries {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    /* Somebody's book can be three hundred entries. The panel shows the shape of
       it and scrolls; the whole text arrives the moment you add it. */
    max-height: 200px;
    overflow: auto;
    border-top: 1px solid var(--border);
    padding-top: 6px;
  }
  .entries li {
    font-size: 0.76rem;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: baseline;
  }
  .entries .title {
    font-weight: 600;
  }
  .entries .keys {
    color: var(--text-dim);
    font-size: 0.7rem;
  }
  .entries .off {
    font-size: 0.66rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--warn);
  }
  .entries .off + .off {
    color: var(--text-dim);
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
