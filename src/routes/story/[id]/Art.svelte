<script lang="ts">
  import { onMount } from 'svelte';
  import { api, ApiError, type AutoPlan, type PictureJob } from '#lib/api';
  import { socket, type KaiEvent } from '#lib/ws';
  import Picture from '#lib/Picture.svelte';

  /** The scene's picture, and the asks that fill it.
   *
   * One slot, one row: the Server files a finished render on the scene named in
   * the subject, so this page asks for *this* beat's background and then shows
   * it without the player going looking for it in a job list. The numbers while
   * it draws are ComfyUI's own step count, forwarded — a spinner that lies
   * about progress is worse than one that says "waiting".
   *
   * Kai also draws on its own when a turn ends, and that render is adopted here
   * exactly like an asked-for one: same numbers, same Stop button. Who thought
   * of the picture is a caption; the job is the same job. When the slot stays
   * empty the page says why, in the Server's sentence, rather than leaving the
   * player to guess whether anything was supposed to happen.
   *
   * Between beats there is nothing to file a picture on, and the button says so
   * instead of starting an ask the Server would refuse.
   */
  interface Props {
    storyId: number;
    /** The open scene, or null when the last one closed. */
    sceneId: number | null;
    /** The scene's background ref, if one has been drawn. */
    ref?: string | null;
    /** The story's newest filed picture, whatever slot drew it. */
    latestRef?: string | null;
    /** Which slot that newest picture was drawn for. */
    latestSlot?: string | null;
    /** Scene title or place, used for the caption and the starting prompt. */
    caption?: string;
    /** Whether this story lets Kai draw between turns. */
    autoArt?: boolean;
    /** Called when a picture lands, so the page re-reads the story. */
    onfiled?: () => void;
  }

  let { storyId, sceneId = null, ref = null, latestRef = null, latestSlot = null, caption = '', autoArt = true, onfiled }: Props =
    $props();

  // The slot shows the story's newest picture, not only the scene's first
  // one: a cover or a portrait filed after the scene's render is still the
  // latest picture of this story, and the player asked to see it here. The
  // scene's own background is what shows while nothing newer has been filed.
  const shownRef = $derived(latestRef ?? ref);
  const shownCaption = $derived(
    latestSlot === 'cover'
      ? 'the story’s cover'
      : latestSlot === 'portrait'
        ? 'a portrait for this story'
        : caption
  );

  let job = $state<PictureJob | null>(null);
  /** True when the render this slot is following was Kai's idea. */
  let byKai = $state(false);
  let asking = $state(false);
  let prompt = $state('');
  let note = $state('');
  let plan = $state<AutoPlan | null>(null);
  /** Held only until the Server's answer agrees with it; the story stays the truth. */
  let autoOverride = $state<boolean | null>(null);
  const autoOn = $derived(autoOverride ?? autoArt);

  const drawing = $derived(job !== null && job.status === 'running');
  const percent = $derived(job?.progress?.percent ?? null);
  const stage = $derived(job?.progress?.stage || job?.progress?.state || '');
  /** Why an empty slot is empty, once the Server has been asked.
   *
   * The scene's own answer, not the plan's: Kai may be busy with the story's
   * cover while this beat waits for its background, and "the cover is drawn
   * now" is not an answer to "why is the beach blank".
   */
  const why = $derived(
    ref === null && plan !== null && !plan.scene.will_draw && sceneId !== null
      ? plan.scene.message
      : null
  );

  /** Does this job belong to the beat on screen? Kai's between-turn renders do. */
  function ownsThisScene(p: Partial<PictureJob>): boolean {
    const s = p.subject as Record<string, number | string> | undefined;
    return s?.slot === 'scene' && Number(s?.scene_id) === sceneId;
  }

  /** Ask why the slot is empty. Never loud: an engine that is off is an evening. */
  async function loadPlan() {
    try {
      plan = await api.autoPlan(storyId);
    } catch {
      plan = null;
    }
  }

  async function saveAuto(next: boolean) {
    autoOverride = next;
    note = '';
    try {
      await api.setAutoArt(storyId, next);
      await loadPlan();
    } catch (e) {
      // Back to what the Server says, rather than a tick the story does not hold.
      autoOverride = null;
      note = e instanceof ApiError ? e.message : 'Kai did not take the switch.';
    }
  }

  function openAsk() {
    note = '';
    asking = true;
    if (!prompt.trim()) prompt = caption.trim();
  }

  /** Focus the box the moment it appears — the keyboard is already there. */
  function focus(node: HTMLInputElement) {
    node.focus();
  }

  async function draw() {
    const text = prompt.trim();
    if (!text || sceneId === null) return;
    note = '';
    try {
      const res = await api.generatePicture({
        prompt: text,
        shape: 'scene',
        subject: { slot: 'scene', story_id: storyId, scene_id: sceneId }
      });
      job = res.job;
      byKai = false;
      asking = false;
    } catch (e) {
      // The Server answers in a sentence meant for a person — no engine
      // answering, no checkpoint installed, a slot with nothing to file on —
      // so the sentence goes on the screen unchanged.
      note = e instanceof ApiError ? e.message : 'The ask did not reach Kai.';
    }
  }

  async function cancel() {
    if (!job) return;
    try {
      settle((await api.cancelPictureJob(job.id)).job);
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'It is still drawing.';
    }
  }

  function settle(next: PictureJob) {
    job = next;
    if (next.status === 'complete') {
      // The row carries the picture now; let the page read it back rather than
      // assuming this component's copy of the ref is the truth.
      onfiled?.();
      if (!next.attached) note = 'The picture is kept, but there was nothing to hang it on.';
    } else if (next.status === 'failed') {
      note = next.error ?? 'The picture failed.';
    } else if (next.status === 'cancelled') {
      note = 'Stopped. Nothing was filed.';
    }
  }

  async function poll() {
    if (!job) return;
    try {
      settle((await api.pictureJob(job.id)).job);
    } catch {
      /* keep the last number; the next tick asks again */
    }
  }

  // The bus is the fast path. The poll is there for the phone in a pocket,
  // whose socket is asleep: reopening the tab should find a finished picture
  // without needing an event that arrived while it was dark.
  $effect(() => {
    if (!drawing) return;
    const timer = setInterval(() => void poll(), 2500);
    return () => clearInterval(timer);
  });

  // A new beat is a new slot: whatever this component was following belongs to
  // the scene that closed, and the empty frame deserves a fresh reason.
  $effect(() => {
    void sceneId;
    job = null;
    byKai = false;
    if (ref === null) void loadPlan();
    else plan = null;
  });

  onMount(() => {
    const offs = [
      socket.on('job.progress', (ev: KaiEvent) => {
        const p = ev.payload as Partial<PictureJob> & { job?: string };
        if (job !== null && p.job === job.id) {
          settle(ev.payload as unknown as PictureJob);
          return;
        }
        // A render Kai started between turns belongs to this slot like one the
        // player asked for. Adopting it is what puts honest numbers on a
        // picture nobody pressed a button for.
        if (job === null && p.status === 'running' && ownsThisScene(p)) {
          byKai = true;
          job = ev.payload as unknown as PictureJob;
        }
      }),
      socket.on('art.attach', (ev: KaiEvent) => {
        const p = ev.payload as { story_id?: number };
        if (p.story_id !== storyId) return;
        onfiled?.();
      })
    ];
    return () => offs.forEach((off) => off());
  });
</script>

<section class="art">
  {#if shownRef}
    <div class="frame">
      <Picture ref={shownRef} alt={shownCaption || 'the scene'} />
      {#if drawing}
        <div class="again">
          <span>
            {percent === null
              ? (byKai ? 'Kai is drawing a new one' : 'drawing a new one')
              : `${Math.round(percent)}%`}
          </span>
          {#if stage}<span class="stage">{stage}</span>{/if}
        </div>
      {/if}
    </div>
  {:else if drawing}
    <div class="blank">
      <span class="big">{percent === null ? 'drawing…' : `${Math.round(percent)}%`}</span>
      <span class="stage">{byKai ? 'Kai is drawing this scene' : 'this scene'}</span>
      {#if stage}<span class="stage">{stage}</span>{/if}
      <div class="track"><span style="width: {Math.max(2, percent ?? 0)}%"></span></div>
      <button class="stop" onclick={cancel}>Stop</button>
    </div>
  {:else}
    <div class="blank">
      <span class="hint">
        {sceneId === null ? 'between scenes' : 'no picture for this scene yet'}
      </span>
      {#if why}<span class="stage">{why}</span>{/if}
    </div>
  {/if}

  <div class="row">
    {#if asking}
      <form
        class="ask"
        onsubmit={(e) => {
          e.preventDefault();
          void draw();
        }}
      >
        <input
          type="text"
          use:focus
          bind:value={prompt}
          placeholder="what should the picture show?"
          maxlength="400"
        />
        <button type="submit" disabled={!prompt.trim()}>Draw</button>
        <button type="button" class="quiet" onclick={() => (asking = false)}>Never mind</button>
      </form>
    {:else if !drawing}
      <button class="draw" disabled={sceneId === null} onclick={openAsk}>
        {ref ? 'Draw it again' : 'Draw this scene'}
      </button>
      <label class="auto" title="Kai draws the scene on screen once a turn is finished">
        <input
          type="checkbox"
          checked={autoOn}
          onchange={(e) => void saveAuto((e.target as HTMLInputElement).checked)}
        />
        draw new scenes by themselves
      </label>
      {#if sceneId === null}
        <span class="dim tiny">a picture needs an open scene</span>
      {/if}
    {:else}
      <button class="stop" onclick={cancel}>Stop</button>
    {/if}
  </div>

  {#if note}
    <p class="note">{note}</p>
  {/if}
</section>

<style>
  .art {
    display: grid;
    gap: 8px;
  }
  .frame {
    position: relative;
    /* The pictures are drawn near 3:2; a fixed 190 px strip cropped them to a
     * face. The frame now keeps the picture's own proportion, so the whole
     * illustration is on screen and grows with the column. */
    --pic-w: 100%;
    --pic-h: 100%;
    aspect-ratio: 3 / 2;
    --pic-radius: 12px;
  }
  .again {
    position: absolute;
    left: 8px;
    bottom: 8px;
    display: flex;
    gap: 8px;
    align-items: baseline;
    padding: 3px 9px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.55);
    color: #fff;
    font-size: 0.72rem;
  }
  .blank {
    aspect-ratio: 3 / 2;
    border: 1px dashed var(--border);
    border-radius: 12px;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 8px;
    background: var(--bg-raised);
  }
  .hint {
    color: var(--text-dim);
    font-size: 0.78rem;
    font-style: italic;
  }
  .big {
    font-size: 1.1rem;
    font-weight: 700;
    color: var(--accent);
  }
  .stage {
    color: var(--text-dim);
    font-size: 0.74rem;
  }
  .track {
    width: 180px;
    height: 3px;
    border-radius: 2px;
    background: var(--border);
    overflow: hidden;
  }
  .track span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 34px;
  }
  .ask {
    display: flex;
    gap: 6px;
    flex: 1;
  }
  .ask input {
    flex: 1;
    min-width: 0;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text);
    padding: 8px 10px;
    font-size: 0.86rem;
  }
  .draw {
    padding: 7px 14px;
    font-size: 0.84rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    background: transparent;
    color: var(--accent);
    cursor: pointer;
  }
  .stop {
    padding: 7px 14px;
    font-size: 0.8rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: transparent;
    color: var(--text-dim);
    cursor: pointer;
  }
  .quiet {
    background: transparent;
    border: 0;
    color: var(--text-dim);
    font-size: 0.8rem;
    cursor: pointer;
  }
  .auto {
    display: flex;
    align-items: center;
    gap: 5px;
    color: var(--text-dim);
    font-size: 0.74rem;
    cursor: pointer;
  }
  .auto input {
    accent-color: var(--accent);
  }
  .note {
    margin: 0;
    font-size: 0.76rem;
    color: var(--warn);
  }
  .tiny {
    font-size: 0.72rem;
  }
</style>
