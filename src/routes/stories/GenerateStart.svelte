<script lang="ts">
  import { api, ApiError } from '#lib/api';

  let { onCreated, onCancel }: {
    onCreated: (storyId: number) => void;
    onCancel: () => void;
  } = $props();

  let vibe = $state('');
  let tone = $state('');
  let genre = $state('');
  let setting = $state('');
  let role = $state('');
  let busy = $state(false);
  let error = $state('');

  /** The wishes the seed prompt folds in; '' leaves it to the model. */
  const GENRES = [
    '', 'fantasy', 'science fiction', 'horror', 'mystery', 'romance', 'western',
    'post-apocalyptic', 'steampunk', 'pirates', 'noir', 'fairy tale',
    'space opera', 'urban fantasy'
  ];
  const TONES = ['', 'grim', 'hopeful', 'cozy', 'tense', 'melancholy', 'humorous', 'epic', 'dreamlike'];
  const SETTINGS = [
    '', 'medieval', 'ancient', 'Victorian', 'modern day', 'far future',
    'deep space', 'underwater', 'the frontier', 'a dream', 'historical',
    'after the collapse'
  ];
  const ROLES = [
    '', 'a lone hero', 'a small crew', 'a ruler', 'an outsider', 'an expert',
    'nobody special', 'a child', 'the last of them'
  ];

  async function generate() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const res = await api.generateStart({
        vibe: vibe.trim(),
        tone,
        genre,
        setting,
        role
      });
      onCreated(res.story.id);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Could not start the story';
    } finally {
      busy = false;
    }
  }
</script>

<form class="card gen-start" onsubmit={(e) => { e.preventDefault(); generate(); }}>
  <h2>Help me generate one</h2>
  <p class="dim small">
    Answer what you like and Kai invents the world, the title and the first
    scene. Every answer is a wish, not an order — leave one out and it is
    surprise-me.
  </p>
  <div class="knobs">
    <label>
      Genre
      <select bind:value={genre}>
        {#each GENRES as g}
          <option value={g}>{g || 'Surprise me'}</option>
        {/each}
      </select>
    </label>
    <label>
      Tone
      <select bind:value={tone}>
        {#each TONES as t}
          <option value={t}>{t || 'Surprise me'}</option>
        {/each}
      </select>
    </label>
    <label>
      Setting
      <select bind:value={setting}>
        {#each SETTINGS as s}
          <option value={s}>{s || 'Surprise me'}</option>
        {/each}
      </select>
    </label>
    <label>
      You are
      <select bind:value={role}>
        {#each ROLES as r}
          <option value={r}>{r || 'Surprise me'}</option>
        {/each}
      </select>
    </label>
  </div>
  <label>
    Anything else in the mood? <span class="dim">(optional)</span>
    <textarea
      bind:value={vibe}
      rows="3"
      maxlength="500"
      placeholder="A heist on a train that never stops…"
    ></textarea>
  </label>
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
  .knobs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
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