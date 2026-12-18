<script lang="ts">
  import { api, ApiError } from '#lib/api';

  let { onCreated, onCancel }: {
    onCreated: (storyId: number) => void;
    onCancel: () => void;
  } = $props();

  let vibe = $state('');
  let tone = $state('');
  let genre = $state('');
  let busy = $state(false);
  let error = $state('');

  /** The tones the seed prompt knows; 'any' leaves it to the model. */
  const TONES = ['', 'dark fantasy', 'science fiction', 'horror', 'romance', 'swashbuckling', 'cozy', 'absurd'];

  async function generate() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const res = await api.generateStart(vibe.trim(), tone, genre.trim());
      onCreated(res.story.id);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not start the story';
    } finally {
      busy = false;
    }
  }
</script>

<form class="card gen-start" onsubmit={(e) => { e.preventDefault(); generate(); }}>
  <h2>Generate a Start</h2>
  <p class="dim small">
    No card, no premise. Say what you are in the mood for and Kai invents the
    world, the title and the first scene.
  </p>
  <label>
    The mood
    <textarea
      bind:value={vibe}
      rows="3"
      maxlength="500"
      placeholder="A heist on a train that never stops…"
    ></textarea>
  </label>
  <div class="choices">
    <label>
      Tone
      <select bind:value={tone}>
        {#each TONES as t}
          <option value={t}>{t || 'Surprise me'}</option>
        {/each}
      </select>
    </label>
    <label>
      Genre
      <input
        bind:value={genre}
        maxlength="60"
        placeholder="gothic, space western…"
      />
    </label>
  </div>
  {#if error}<p class="error-text">{error}</p>{/if}
  <div class="actions">
    <button type="button" class="ghost" onclick={onCancel}>Cancel</button>
    <button type="submit" disabled={busy}>
      {busy ? 'Inventing the first scene…' : 'Generate'}
    </button>
  </div>
</form>

<style>
  .gen-start {
    display: grid;
    gap: 12px;
    padding: 16px;
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  label {
    display: grid;
    gap: 5px;
    font-size: 0.85rem;
    color: var(--text-dim);
  }
  textarea {
    resize: vertical;
  }
  .choices {
    display: flex;
    gap: 10px;
  }
  .choices label {
    flex: 1;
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
</style>