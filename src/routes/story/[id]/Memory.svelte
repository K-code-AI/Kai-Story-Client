<script lang="ts">
  import { untrack } from 'svelte';
  import { api, ApiError, type Memory } from '#lib/api';

  let { storyId, since = 0 }: { storyId: number; since?: number } = $props();

  let open = $state(false);
  let items = $state<Memory[]>([]);
  let kinds = $state<string[]>(['fact', 'event', 'goal', 'trait', 'summary']);
  let total = $state(0);
  let query = $state('');
  let text = $state('');
  let kind = $state('fact');
  let busy = $state(false);
  let note = $state('');
  let block = $state('');
  let blockMeta = $state('');

  // Kai writes to this store while you play, so an open panel follows the story
  // instead of showing whatever was true when you opened it. `untrack` keeps the
  // search box from firing a request on every keystroke.
  $effect(() => {
    if (open) untrack(() => load());
  });

  async function toggle() {
    open = !open;
    note = '';
  }

  async function load() {
    busy = true;
    try {
      const res = await api.memories(storyId, query.trim() || undefined);
      items = res.memories;
      total = res.total;
      if (res.kinds.length) kinds = res.kinds;
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'Could not read the memory store';
    } finally {
      busy = false;
    }
  }

  async function add() {
    const value = text.trim();
    if (!value) return;
    busy = true;
    note = '';
    try {
      const res = await api.remember(storyId, { text: value, kind });
      // `unchanged` is a real answer: Kai already held this and did not dup it.
      note =
        res.status === 'created' ? '' : `Kai already had that (${res.status}).`;
      text = '';
      await load();
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'Could not remember that';
    } finally {
      busy = false;
    }
  }

  async function pin(m: Memory) {
    busy = true;
    try {
      await api.patchMemory(storyId, m.id, { pinned: !m.pinned });
      await load();
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'Could not pin that';
    } finally {
      busy = false;
    }
  }

  async function forget(m: Memory) {
    busy = true;
    try {
      await api.forgetMemory(storyId, m.id);
      await load();
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'Could not forget that';
    } finally {
      busy = false;
    }
  }

  async function showBlock() {
    busy = true;
    note = '';
    try {
      const res = await api.memoryContext(storyId, query.trim());
      block = res.block || '(nothing — no memory reached the prompt for this)';
      blockMeta = `${res.used} of ${res.store} memories · ~${res.approx_tokens} tokens · index ${res.index}`;
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'Could not build the block';
    } finally {
      busy = false;
    }
  }
</script>

<section class="memory">
  <button class="head" onclick={toggle} aria-expanded={open}>
    <span class="title">What Kai remembers</span>
    <span class="dim">{busy ? '…' : total ? `${total} kept` : 'nothing yet'}</span>
    <span class="chev" aria-hidden="true">{open ? '▾' : '▸'}</span>
  </button>

  {#if open}
    <div class="body">
      <form
        class="add"
        onsubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          type="text"
          placeholder="Something Kai should not lose"
          bind:value={text}
          maxlength="1200"
        />
        <select bind:value={kind} aria-label="Kind">
          {#each kinds as k (k)}
            <option value={k}>{k}</option>
          {/each}
        </select>
        <button type="submit" class="go" disabled={busy || !text.trim()}>Remember</button>
      </form>

      <div class="find">
        <input
          type="search"
          placeholder="Search what is kept"
          bind:value={query}
          onkeydown={(e) => e.key === 'Enter' && load()}
        />
        <button class="ghost" onclick={showBlock} disabled={busy}>What is sent</button>
      </div>

      {#if block}
        <pre class="block">{block}</pre>
        <p class="dim tiny">{blockMeta}</p>
      {/if}

      {#if note}
        <p class="dim tiny">{note}</p>
      {/if}

      {#if items.length === 0 && !busy}
        <p class="dim tiny">
          Nothing here yet. Kai writes to this store every few turns, and whatever you add is kept
          beside it.
        </p>
      {:else}
        <ul>
          {#each items as m (m.id)}
            <li class:pin={m.pinned}>
              <p class="text">{m.text}</p>
              <p class="meta">
                <span>{m.kind}</span>
                <span>· imp {m.importance}</span>
                <span>· {m.source === 'player' ? 'you' : m.source}</span>
                {#if m.turn_id}
                  <span>· turn {m.turn_id}</span>
                {/if}
                <button class="act" onclick={() => pin(m)}>{m.pinned ? 'unpin' : 'pin'}</button>
                <button class="act" onclick={() => forget(m)}>forget</button>
              </p>
            </li>
          {/each}
        </ul>
        <p class="dim tiny">
          Pinned rows go into every prompt whether the search liked them or not.
        </p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .memory {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg-raised);
    margin-top: 14px;
  }
  .head {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 11px 14px;
    background: transparent;
    border: 0;
    color: var(--text);
    cursor: pointer;
    font-size: 0.9rem;
  }
  .title {
    font-weight: 600;
  }
  .chev {
    margin-left: auto;
    color: var(--text-dim);
  }
  .body {
    padding: 0 14px 14px;
    display: grid;
    gap: 10px;
  }
  .add,
  .find {
    display: flex;
    gap: 6px;
  }
  input,
  select {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text);
    padding: 8px 10px;
    font-size: 0.86rem;
    min-width: 0;
    flex: 1;
  }
  select {
    flex: 0 0 auto;
  }
  .go {
    padding: 8px 12px;
    font-size: 0.86rem;
  }
  .ghost {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 8px 12px;
    font-size: 0.86rem;
    cursor: pointer;
  }
  .block {
    margin: 0;
    padding: 10px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    font-size: 0.74rem;
    line-height: 1.45;
    white-space: pre-wrap;
    overflow-x: auto;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  li {
    border-left: 2px solid var(--border);
    padding-left: 10px;
  }
  li.pin {
    border-left-color: var(--accent);
  }
  .text {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.45;
  }
  .meta {
    margin: 3px 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    color: var(--text-dim);
    font-size: 0.72rem;
  }
  .act {
    background: transparent;
    border: 0;
    color: var(--text-dim);
    font-size: 0.72rem;
    text-decoration: underline;
    cursor: pointer;
    padding: 0;
  }
  .tiny {
    font-size: 0.72rem;
    margin: 0;
  }
</style>
