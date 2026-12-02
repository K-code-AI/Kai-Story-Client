<script lang="ts">
  import { api } from '#lib/api';

  let {
    onCreated,
    onCancel
  }: {
    onCreated: (storyId: number) => void;
    onCancel: () => void;
  } = $props();

  let title = $state('');
  let premise = $state('');
  let character = $state('');
  let tone = $state('');
  let busy = $state(false);
  let error = $state('');

  const tones = ['', 'dark fantasy', 'science fiction', 'horror', 'romance', 'swashbuckling', 'cozy', 'absurd'];

  async function create() {
    if (!title.trim() || busy) return;
    busy = true;
    error = '';
    try {
      const res = await api.createStory({
        title: title.trim(),
        premise: premise.trim() || undefined,
        character_name: character.trim() || undefined,
        tone: tone || undefined
      });
      onCreated(res.story.id);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Could not start the story';
    } finally {
      busy = false;
    }
  }
</script>

<form class="card new-story" onsubmit={(e) => { e.preventDefault(); create(); }}>
  <h2>A new story</h2>
  <label>
    Title
    <input type="text" bind:value={title} placeholder="Ashes of the Ninth Gate" maxlength="200" />
  </label>
  <label>
    Premise <span class="dim">(what kind of world?)</span>
    <textarea
      bind:value={premise}
      rows="3"
      maxlength="4000"
      placeholder="A drowned city where a dying cult keeps waking old gods…"
    ></textarea>
  </label>
  <div class="row">
    <label>
      Your character
      <input type="text" bind:value={character} placeholder="Vex, a salvage diver" maxlength="120" />
    </label>
    <label>
      Tone
      <select bind:value={tone}>
        {#each tones as t}
          <option value={t}>{t === '' ? 'game decides' : t}</option>
        {/each}
      </select>
    </label>
  </div>
  {#if error}<p class="error-text">{error}</p>{/if}
  <div class="actions">
    <button type="button" class="ghost" onclick={onCancel}>Cancel</button>
    <button type="submit" disabled={busy || !title.trim()}>
      {busy ? 'Opening the first scene…' : 'Begin'}
    </button>
  </div>
</form>

<style>
  .new-story {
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
  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  textarea {
    resize: vertical;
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
