<script lang="ts">
  import { api, ApiError } from '#lib/api';
  import { fileToBase64 } from '#lib/api';

  let { onCreated, onCancel }: {
    onCreated: (storyId: number) => void;
    onCancel: () => void;
  } = $props();

  const MAX_CARD_BYTES = 32 * 1024 * 1024;

  let picker: HTMLInputElement | undefined = $state();
  let pending: Awaited<ReturnType<typeof api.importCard>> | null = $state(null);
  let busy = $state(false);
  let error = $state('');
  // What the player says the card is, once they have said otherwise; empty
  // keeps the detection.
  let override: '' | 'character' | 'scenario' = $state('');

  async function onPick() {
    const file = picker?.files?.[0];
    if (picker) picker.value = '';
    if (!file) return;
    error = '';
    busy = true;
    if (file.size > MAX_CARD_BYTES) {
      error = `${file.name} is bigger than the 32 MB a card file can be.`;
      busy = false;
      return;
    }
    try {
      pending = await api.importCard(await fileToBase64(file), file.name);
      override = '';
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'That file could not be read as a card';
    } finally {
      busy = false;
    }
  }

  /** The card is in; now it becomes a story — with them, or inside it. */
  async function start(force: boolean) {
    if (!pending) return;
    busy = true;
    error = '';
    try {
      const created = await api.confirmImport(pending.token, force, override || undefined);
      const title = created.name || 'Untitled';
      const story = await api.createStory(
        created.kind === 'scenario'
          ? { title, world_id: created.id }
          : { title, character_id: created.id }
      );
      onCreated(story.story.id);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'import_expired') {
        pending = null;
        error = 'That preview timed out. Pick the file again.';
      } else {
        error = e instanceof ApiError ? e.message : 'Could not start the story';
      }
    } finally {
      busy = false;
    }
  }
</script>

<form class="card png-start" onsubmit={(e) => { e.preventDefault(); start(pending?.is_duplicate ?? false); }}>
  <h2>Load a PNG</h2>
  <p class="dim small">
    A character card starts a chat with them. A scenario card starts an adventure
    in its world. The card decides which — you do not have to choose.
  </p>

  {#if !pending}
    <button type="button" class="new" disabled={busy} onclick={() => picker?.click()}>
      {busy ? 'Reading…' : 'Pick a card file (.png or .json)'}
    </button>
  {:else}
    <p>
      <strong>{pending.preview.name || 'Untitled'}</strong>
      — detected as
      <strong>{(override || pending.preview.kind) === 'scenario' ? 'a world' : 'a character'}</strong>.
      {#if (override || pending.preview.kind) === 'scenario'}
        The story begins inside it.
      {:else}
        The story begins with them.
      {/if}
    </p>
    <div class="kind-choice" role="radiogroup" aria-label="What the card is">
      <button
        type="button"
        class={(override || pending.preview.kind) === 'character' ? 'on' : ''}
        onclick={() => (override = 'character')}
      >Character</button>
      <button
        type="button"
        class={(override || pending.preview.kind) === 'scenario' ? 'on' : ''}
        onclick={() => (override = 'scenario')}
      >Scenario / World</button>
    </div>
    {#if pending.preview.summary}
      <p class="dim small">{pending.preview.summary.slice(0, 300)}</p>
    {/if}
    {#if pending.is_duplicate}
      <p class="dim small">
        You already have this one; starting again makes a second copy.
      </p>
    {/if}
  {/if}

  {#if error}<p class="error-text">{error}</p>{/if}
  <div class="actions">
    <button type="button" class="ghost" onclick={onCancel}>Cancel</button>
    {#if pending}
      <button type="submit" disabled={busy}>
        {busy ? 'Opening the first scene…' : 'Start the story'}
      </button>
    {/if}
  </div>
  <input bind:this={picker} type="file" accept=".png,.json,image/png" hidden onchange={onPick} />
</form>

<style>
  .png-start {
    display: grid;
    gap: 12px;
    padding: 16px;
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }
  .ghost {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-dim);
  }
  .kind-choice {
    display: flex;
    gap: 8px;
  }
  .kind-choice button {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 5px 11px;
    font-size: 0.8rem;
  }
  .kind-choice button.on {
    border-color: var(--accent, currentColor);
    color: var(--text);
  }
</style>