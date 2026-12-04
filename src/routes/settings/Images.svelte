<script lang="ts">
  import { onMount } from 'svelte';
  import { api, ApiError, type ImageEngine, type PictureJob } from '#lib/api';
  import { currentUser } from '#lib/config';
  import Picture from '#lib/Picture.svelte';
  import { socket, type KaiEvent } from '#lib/ws';

  /** The drawing half of an admin's settings: which engine Kai asks, what that
   * engine has installed, and a picture that proves the wiring.
   *
   * Every control here reports the *attempt* rather than an acknowledgement.
   * "Saved" is not something a person can check; "ComfyUI 0.3.40, 3 checkpoints,
   * 11.9 GB free" is. Saving an address that does not answer keeps the address
   * and shows the reason, because an engine switched off for the evening is a
   * normal evening — and Kai that forgot where the engine lives could not
   * notice it coming back.
   *
   * Players do not see this page. Pointing Kai at an engine decides where the
   * machine spends its GPU and what code that engine runs; pressing "draw this
   * scene" is any player's call, and that button lives on the story itself.
   */

  let engine = $state<ImageEngine | null>(null);
  let url = $state('');
  let note = $state('');
  let busy = $state(false);

  let prompt = $state('a lighthouse above a grey sea at dusk');
  let style = $state('anime');
  let shape = $state('scene');
  let checkpoint = $state('');
  let styles = $state<{ id: string; label: string }[]>([]);
  let shapes = $state<{ id: string; width: number; height: number }[]>([]);
  let job = $state<PictureJob | null>(null);

  let jobs = $state<PictureJob[]>([]);
  let graph = $state('');
  let verdict = $state('');

  const isAdmin = $derived($currentUser?.role === 'admin');
  const drawing = $derived(job !== null && job.status === 'running');
  const percent = $derived(job?.progress?.percent ?? null);
  const stage = $derived(job?.progress?.stage || job?.progress?.state || '');

  onMount(() => {
    if (!isAdmin) return;
    void read();
    void presets();
    void recent();
    const off = socket.on('job.progress', (ev: KaiEvent) => {
      const p = ev.payload as { job?: string; status?: string };
      if (job !== null && p.job === job.id) {
        job = ev.payload as unknown as PictureJob;
        if (p.status && p.status !== 'running') void recent();
      }
    });
    return () => off();
  });

  async function read() {
    try {
      engine = await api.imageEngine();
      if (!url.trim()) url = engine.url ?? '';
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'Kai would not say what engine it uses.';
    }
  }

  async function presets() {
    try {
      const res = await api.imagePresets();
      styles = res.styles.map((s) => ({ id: s.id, label: s.label }));
      shapes = res.shapes;
      style = res.defaults.style;
      shape = res.defaults.shape;
    } catch {
      /* the pickers stay empty; the engine answer above is the headline */
    }
  }

  async function recent() {
    try {
      jobs = (await api.pictureJobs()).jobs.slice(0, 6);
    } catch {
      /* no list is not a failure worth a message over the engine's own */
    }
  }

  async function save() {
    busy = true;
    note = '';
    try {
      engine = await api.setImageEngine(url.trim());
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'That address was not accepted.';
    } finally {
      busy = false;
    }
  }

  async function retest() {
    busy = true;
    note = '';
    try {
      engine = await api.testImageEngine();
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'The engine did not answer.';
    } finally {
      busy = false;
    }
  }

  async function draw() {
    note = '';
    try {
      // No subject on purpose: this is a wiring test, so the picture belongs to
      // no scene and no story. It is kept and shown here, and hangs nowhere.
      job = (
        await api.generatePicture({
          prompt: prompt.trim(),
          style,
          shape,
          checkpoint: checkpoint || undefined
        })
      ).job;
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'The ask did not reach Kai.';
    }
  }

  async function cancel() {
    if (!job) return;
    try {
      job = (await api.cancelPictureJob(job.id)).job;
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'It is still drawing.';
    }
  }

  async function validate() {
    verdict = '';
    let parsed: unknown;
    try {
      parsed = JSON.parse(graph);
    } catch {
      verdict = 'That is not JSON, so nothing was sent.';
      return;
    }
    try {
      const res = await api.validateWorkflow(parsed);
      verdict = res.usable
        ? `${res.nodes} nodes, all of them present here. It would run.`
        : `Missing on this instance: ${res.missing.join(', ')}`;
    } catch (e) {
      verdict = e instanceof ApiError ? e.message : 'The check did not happen.';
    }
  }

  function gib(n: number | null): string {
    return n === null ? '—' : `${(n / 1024 ** 3).toFixed(1)} GB`;
  }
</script>

{#if isAdmin}
  <section class="card">
    <h2>Drawing</h2>

    <div class="line">
      <input type="url" bind:value={url} placeholder="http://127.0.0.1:8188" />
      <button class="primary" disabled={busy || !url.trim()} onclick={save}>Save &amp; check</button>
      <button disabled={busy} onclick={retest}>Check again</button>
    </div>

    {#if engine}
      {#if engine.connected}
        <p class="ok">
          ComfyUI {engine.version ?? '(version unknown)'} at {engine.url} ·
          {engine.nodes ?? '?'} nodes · {engine.checkpoints.length}
          {engine.checkpoints.length === 1 ? 'checkpoint' : 'checkpoints'}
        </p>
        {#if engine.devices.length}
          <ul class="devices">
            {#each engine.devices as d (d.name)}
              <li>{d.name} · {gib(d.vram_free)} free of {gib(d.vram_total)}</li>
            {/each}
          </ul>
        {/if}
        {#if engine.checkpoints.length === 0}
          <p class="warn">
            Nothing to draw with: the loader sees no checkpoint. Put a
            <code>.safetensors</code> in ComfyUI's <code>models/checkpoints</code> and
            check again.
          </p>
        {/if}
      {:else}
        <p class="warn">{engine.error ?? 'The engine is not answering.'}</p>
        <p class="dim small">
          The address is kept. Kai will draw as soon as it answers again.
        </p>
      {/if}
    {:else}
      <p class="dim small">No engine set yet. Kai writes words until one is pointed at.</p>
    {/if}

    {#if note}
      <p class="warn">{note}</p>
    {/if}

    {#if engine?.connected}
      <div class="test">
        <input type="text" bind:value={prompt} placeholder="what should the test picture show?" />
        <div class="picks">
          <select bind:value={style} aria-label="style">
            {#each styles as s (s.id)}
              <option value={s.id}>{s.label}</option>
            {/each}
          </select>
          <select bind:value={shape} aria-label="shape">
            {#each shapes as s (s.id)}
              <option value={s.id}>{s.id} · {s.width}×{s.height}</option>
            {/each}
          </select>
          <select bind:value={checkpoint} aria-label="checkpoint">
            <option value="">engine default</option>
            {#each engine.checkpoints as c (c)}
              <option value={c}>{c}</option>
            {/each}
          </select>
          {#if drawing}
            <button onclick={cancel}>Stop</button>
          {:else}
            <button disabled={!prompt.trim()} onclick={draw}>Test render</button>
          {/if}
        </div>

        {#if job}
          <p class="dim small">
            {#if job.status === 'running'}
              {percent === null ? 'queued' : `${Math.round(percent)}%`}
              {#if stage} · {stage}{/if} · {job.elapsed}s
            {:else if job.status === 'complete'}
              done in {job.elapsed}s · seed {job.seed}
            {:else if job.status === 'cancelled'}
              stopped after {job.elapsed}s
            {:else}
              {job.error ?? 'it failed'}
            {/if}
          </p>
          {#if job.media_ref}
            <div class="proof" title="This picture is kept. It hangs on no scene — a test render asks for no slot.">
              <Picture ref={job.media_ref} alt="test render" />
            </div>
          {/if}
        {/if}
      </div>

      {#if jobs.length}
        <ul class="recent">
          {#each jobs as j (j.id)}
            <li>
              <span class="st" class:good={j.status === 'complete'} class:bad={j.status === 'failed'}>
                {j.status}
              </span>
              <span class="what">{j.prompt}</span>
              {#if j.attached}<span class="dim">{j.attached}</span>{/if}
            </li>
          {/each}
        </ul>
      {/if}

      <details class="graph">
        <summary>Paste a workflow to check it against this engine</summary>
        <textarea rows="6" bind:value={graph} placeholder="the JSON ComfyUI exports"></textarea>
        <button disabled={!graph.trim()} onclick={validate}>Check it</button>
        {#if verdict}
          <p class="dim small">{verdict}</p>
        {/if}
      </details>
    {/if}
  </section>
{/if}

<style>
  .line {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  input[type='url'],
  input[type='text'] {
    flex: 1;
    min-width: 0;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text);
    padding: 8px 10px;
    font-size: 0.86rem;
  }
  .devices {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    font-size: 0.76rem;
    color: var(--text-dim);
  }
  .ok {
    margin: 8px 0 0;
    font-size: 0.84rem;
    color: var(--ok);
  }
  .warn {
    margin: 8px 0 0;
    font-size: 0.82rem;
    color: var(--warn);
  }
  .small {
    font-size: 0.76rem;
  }
  .test {
    margin-top: 14px;
    display: grid;
    gap: 8px;
  }
  .picks {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
  }
  select {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text);
    padding: 6px 8px;
    font-size: 0.8rem;
  }
  .proof {
    --pic-w: 200px;
    --pic-h: 150px;
  }
  .recent {
    list-style: none;
    margin: 14px 0 0;
    padding: 0;
    display: grid;
    gap: 4px;
    font-size: 0.76rem;
  }
  .recent li {
    display: flex;
    gap: 8px;
    align-items: baseline;
    min-width: 0;
  }
  .what {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-dim);
  }
  .st {
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-size: 0.66rem;
    color: var(--text-dim);
  }
  .st.good {
    color: var(--ok);
  }
  .st.bad {
    color: var(--warn);
  }
  .graph {
    margin-top: 14px;
    display: grid;
    gap: 8px;
  }
  .graph summary {
    font-size: 0.8rem;
    color: var(--text-dim);
    cursor: pointer;
  }
  textarea {
    width: 100%;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text);
    padding: 8px 10px;
    font-size: 0.76rem;
    font-family: var(--font-mono, monospace);
  }
</style>
