<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api, ApiError, type StoryOrigin, type StorySummary, type StoryTurn } from '#lib/api';
  import { authToken } from '#lib/config';
  import { socket, type KaiEvent } from '#lib/ws';
  import Memory from './Memory.svelte';
  import Picture from '#lib/Picture.svelte';
  import Share from './Share.svelte';

  const connState = socket.state;

  let story = $state<StorySummary | null>(null);
  // Whose telling this branched from, when the player started it from a tile.
  let origin = $state<StoryOrigin | null>(null);
  let turns = $state<StoryTurn[]>([]);
  let streamText = $state(''); // live narrative being streamed
  let streamingTurnId = $state<number | null>(null);
  let choices = $state<string[]>([]);
  let busy = $state(false); // a turn is in flight
  // The story model is off the card while a picture draws, so a query now
  // would wait for a reload. The server announces the intention (art.start)
  // and the outcome (art.attach / art.fail); until then the next turn waits.
  let drawing = $state<string | null>(null);
  let error = $state('');
  // Why this pause is longer than a pause should be. Under some GPU policies a
  // picture took the story model off the card, and a reload is minutes on a
  // cold disk. A spinner that hides that teaches the player that Kai is slow.
  let waiting = $state('');
  let freeText = $state('');
  let freeMode = $state(false);
  let loadError = $state('');

  let scroller: HTMLDivElement | undefined = $state();
  let storyId = $derived(Number(page.params.id));

  /** Where we are, in the words the shelf used: "Chapter 2 · Scene 3 — Dockside". */
  let where = $derived.by(() => {
    const p = story?.progress;
    if (!p || p.chapter === 0) return '';
    const scene = p.scene > 0 ? `Scene ${p.scene}` : 'between scenes';
    return `Chapter ${p.chapter} · ${scene}${p.scene_location ? ` — ${p.scene_location}` : ''}`;
  });

  /** The play screen's way back: the shelf's ✕ is easy to miss from inside a
   *  story, so the story itself carries the same one-confirm erase. */
  async function deleteStory() {
    if (!story) return;
    if (!confirm(`Delete “${story.title}” for good? Every turn and memory goes with it.`)) return;
    try {
      await api.deleteStory(story.id);
      goto('/stories');
    } catch (e) {
      loadError = e instanceof ApiError ? e.message : 'The story would not go.';
    }
  }

  async function refreshWhereWeStand() {
    try {
      const res = await api.story(storyId);
      story = res.story;
      origin = res.origin;
    } catch {
      /* the next turn's reload will say what is true */
    }
  }

  onMount(() => {
    if (!$authToken) {
      goto('/');
      return;
    }
    socket.connect();
    const offs = [
      socket.on('turn.delta', onDelta),
      socket.on('turn.complete', onComplete),
      socket.on('turn.error', onTurnError),
      socket.on('gpu.wake', onWake),
      // A picture filed for a turn belongs in the transcript where it was
      // drawn, so the bus re-reads the history the moment one lands.
      socket.on('art.attach', (ev: KaiEvent) => {
        if (!mine(ev)) return;
        drawing = null;
        void load();
      }),
      // The intention arrives before the render: block the next turn so the
      // player does not query the story model while it is off the card.
      socket.on('art.start', (ev: KaiEvent) => {
        if (mine(ev)) drawing = slotWord((ev.payload as { slot?: string }).slot);
      }),
      socket.on('art.fail', (ev: KaiEvent) => {
        if (mine(ev)) drawing = null;
      })
    ];
    load();
    return () => offs.forEach((off) => off());
  });

  async function load() {
    loadError = '';
    try {
      const res = await api.story(storyId);
      story = res.story;
      turns = res.turns;
      origin = res.origin;
      const last = turns[turns.length - 1];
      choices = last ? last.choices : [];
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) loadError = 'This story does not exist.';
      else if (e instanceof ApiError && e.status === 403) loadError = 'This story belongs to someone else.';
      else loadError = e instanceof Error ? e.message : 'Could not load the story';
    }
  }

  function mine(ev: KaiEvent): boolean {
    return (ev.payload as { story_id?: number }).story_id === storyId;
  }

  /** The intention in the player's words: which picture Kai is drawing. */
  function slotWord(slot?: string): string {
    if (slot === 'cover') return 'Kai is drawing the cover of this story';
    if (slot === 'portrait') return 'Kai is drawing a portrait for this story';
    return 'Kai is drawing the scene';
  }

  function onDelta(ev: KaiEvent) {
    if (!mine(ev)) return;
    const p = ev.payload as { turn_id: number; text: string };
    if (streamingTurnId !== null && p.turn_id !== streamingTurnId) return;
    streamingTurnId = p.turn_id;
    streamText += p.text;
    scrollToBottom();
  }

  function onComplete(ev: KaiEvent) {
    if (!mine(ev)) return;
    const p = ev.payload as { turn_id: number; narrative: string; choices: string[] };
    // Prefer the canonical parsed narrative; the stream was a preview.
    streamText = '';
    streamingTurnId = null;
    load(); // refresh transcript authoritatively (cheap, keeps state honest)
    choices = p.choices ?? [];
    busy = false;
    waiting = '';
    scrollToBottom();
  }

  function onTurnError(ev: KaiEvent) {
    if (!mine(ev)) return;
    const p = ev.payload as { message?: string };
    streamText = '';
    streamingTurnId = null;
    busy = false;
    waiting = '';
    error = p.message ?? 'The story failed to continue. Try again.';
  }

  function onWake(ev: KaiEvent) {
    if (!mine(ev)) return;
    const p = ev.payload as { seconds?: number; ready?: boolean };
    // The server measured the reload, so the number here is not a guess at how
    // long to tell somebody to wait — it is how long the last one took.
    const secs = Math.max(1, Math.round(p.seconds ?? 0));
    waiting = p.ready
      ? `Kai is bringing the story back onto the graphics card — about ${secs}s.`
      : `The story model is off the graphics card and did not come back. This turn may fail.`;
  }

  async function act(action: string) {
    if (busy || drawing) return;
    busy = true;
    error = '';
    waiting = '';
    choices = [];
    freeMode = false;
    freeText = '';
    streamText = '';
    // Optimistic echo of the player's move.
    turns = [
      ...turns,
      {
        id: -Date.now(),
        seq: turns.length,
        scene_id: null, // not filed under a scene until the Server says so
        user_input: action,
        narrative: '',
        choices: [],
        model: null,
        created_at: new Date().toISOString()
      }
    ];
    scrollToBottom();
    try {
      await api.addTurn(storyId, action);
      // completion arrives via WS turn.complete
    } catch (e) {
      busy = false;
      turns = turns.slice(0, -1); // remove optimistic echo
      error = e instanceof ApiError ? e.message : 'The turn failed';
    }
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      scroller?.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
    });
  }

  /** Focus the free-action input when it appears. */
  function focusAction(node: HTMLInputElement) {
    node.focus();
  }
</script>

<div class="play" bind:this={scroller}>
  <header>
    <button class="back" onclick={() => goto('/stories')} aria-label="Back to stories">←</button>
    <h1>{story?.title ?? '…'}</h1>
    <span class="dot" data-open={$connState}></span>
  </header>

  {#if loadError}
    <p class="error-text center">{loadError}</p>
  {:else}
    {#if origin}
      <p class="origin">
        Started from “{origin.title}” by <strong>{origin.creator}</strong>
      </p>
    {/if}
    {#if where}
      <p class="where">{where}</p>
    {/if}
    {#if story}
      <Share story={story} onchanged={refreshWhereWeStand} />
      <button class="drop-story" onclick={deleteStory}>Delete this story</button>
    {/if}

    <div class="transcript">
      {#each turns as t (t.id)}
        {#if t.user_input && t.seq > 0}
          <div class="you">{t.user_input}</div>
        {/if}
        {#if t.narrative}
          <p class="narrative">{t.narrative}</p>
        {/if}
        {#each t.art ?? [] as a (a.ref)}
          <div class="turn-art"><Picture ref={a.ref} alt="the picture drawn for this turn" /></div>
        {/each}
      {/each}

      {#if streamText}
        <p class="narrative streaming">{streamText}<span class="caret">▌</span></p>
      {:else if busy}
        {#if waiting}
          <p class="waiting">{waiting}</p>
        {/if}
        <p class="thinking"><span></span><span></span><span></span></p>
      {/if}
    </div>



    {#if error}
      <p class="error-text">{error}</p>
    {/if}

    {#if drawing}
      <p class="drawing">{drawing} — the story waits for the picture.</p>
    {/if}

    {#if !busy && !streamText && !drawing}
      <section class="ask">
        <h2>What do you do?</h2>
        <ol class="choices">
          {#each choices as choice, i (i)}
            <li>
              <button class="choice" onclick={() => act(choice)}>
                <span class="num">{i + 1}</span>
                <span>{choice}</span>
              </button>
            </li>
          {/each}
        </ol>

        {#if freeMode}
          <form
            class="free"
            onsubmit={(e) => {
              e.preventDefault();
              if (freeText.trim()) act(freeText.trim());
            }}
          >
            <input
              type="text"
              use:focusAction
              bind:value={freeText}
              placeholder="Type anything you want to do…"
              maxlength="4000"
            />
            <button type="submit" disabled={!freeText.trim()}>Go</button>
          </form>
        {:else}
          <button class="try-else" onclick={() => (freeMode = true)}>Try something else.</button>
        {/if}
      </section>
    {/if}
  {/if}
  {#if story}
    <Memory {storyId} since={turns.length} />
  {/if}
</div>

<style>
  .play {
    max-width: 680px;
    margin: 0 auto;
    padding: 16px 16px 32px;
    display: grid;
    gap: 14px;
    height: 100%;
    overflow-y: auto;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    position: sticky;
    top: 0;
    background: var(--bg);
    padding: 8px 0;
    z-index: 2;
  }
  h1 {
    margin: 0;
    font-size: 1.15rem;
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .back {
    background: transparent;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 6px 12px;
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
  .drop-story {
    margin-top: 10px;
    background: transparent;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text-dim);
    font-size: 0.85rem;
    padding: 6px 12px;
  }
  .drop-story:hover {
    color: var(--fail);
  }
  .where {
    margin: 0 0 10px;
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-dim);
  }
  /* Credit, not wayfinding: whose telling this branched from reads as a
     sentence, not as a location stamp, and it sits above the place markers
     because it explains the story rather than where it is. */
  .origin {
    margin: 0 0 6px;
    font-size: 0.8rem;
    color: var(--text-dim);
  }
  .transcript {
    display: grid;
    gap: 12px;
  }
  .you {
    justify-self: end;
    background: #223046;
    border: 1px solid #2d3f5e;
    color: #cfe0ff;
    padding: 8px 14px;
    border-radius: 16px 16px 4px 16px;
    max-width: 80%;
    font-size: 0.92rem;
  }
  .narrative {
    font-family: var(--font-story);
    font-size: 1.02rem;
    line-height: 1.65;
    margin: 0;
    white-space: pre-wrap;
  }
  /* A picture in the history keeps its own proportion and the column's
   * width: the transcript is text, picture, answer, picture, and each
   * picture sits under the words it was drawn for. */
  .turn-art {
    --pic-w: 100%;
    --pic-h: auto;
    --pic-radius: 12px;
  }
  .caret {
    animation: blink 1s steps(1) infinite;
    color: var(--accent);
  }
  @keyframes blink {
    50% {
      opacity: 0;
    }
  }
  .waiting {
    margin: 6px 0 0;
    font-size: 0.8rem;
    color: var(--text-dim);
    font-style: italic;
  }
  .drawing {
    margin: 10px 0 0;
    padding: 10px 12px;
    border: 1px dashed var(--line, rgba(128, 128, 128, 0.4));
    border-radius: 8px;
    font-size: 0.9rem;
    color: var(--text-dim);
    font-style: italic;
  }
  .thinking {
    display: flex;
    gap: 5px;
    margin: 4px 0;
  }
  .thinking span {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--text-dim);
    animation: pulse 1.2s ease-in-out infinite;
  }
  .thinking span:nth-child(2) {
    animation-delay: 0.2s;
  }
  .thinking span:nth-child(3) {
    animation-delay: 0.4s;
  }
  @keyframes pulse {
    0%,
    100% {
      opacity: 0.25;
      transform: translateY(0);
    }
    50% {
      opacity: 1;
      transform: translateY(-3px);
    }
  }
  .ask {
    border-top: 1px solid var(--border);
    padding-top: 14px;
    display: grid;
    gap: 10px;
  }
  .ask h2 {
    font-size: 0.95rem;
    margin: 0;
    color: var(--text-dim);
    font-weight: 600;
  }
  .choices {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .choice {
    width: 100%;
    text-align: left;
    display: flex;
    gap: 10px;
    align-items: baseline;
    background: var(--bg-raised);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 11px 14px;
    font-size: 0.95rem;
    cursor: pointer;
  }
  .choice:hover {
    border-color: var(--accent);
  }
  .num {
    color: var(--accent);
    font-weight: 700;
    min-width: 1em;
  }
  .try-else {
    justify-self: start;
    background: transparent;
    border: 1px dashed var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 9px 16px;
    font-style: italic;
    cursor: pointer;
  }
  .free {
    display: flex;
    gap: 8px;
  }
  .free input {
    flex: 1;
  }
  .center {
    text-align: center;
    padding: 40px 0;
  }
</style>
