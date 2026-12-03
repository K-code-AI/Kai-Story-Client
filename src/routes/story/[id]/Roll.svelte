<script lang="ts">
  import { untrack } from 'svelte';
  import { api, ApiError, type CheckResult } from '#lib/api';

  let { storyId, since = 0 }: { storyId: number; since?: number } = $props();

  let open = $state(false);
  let stats = $state<Record<string, number>>({});
  let skill = $state('');
  let dc = $state(12);
  let busy = $state(false);
  let note = $state('');
  let last = $state<CheckResult | null>(null);

  // The sheet moves while you play, so an open panel follows the story instead
  // of showing what was true when it opened. `untrack` keeps the skill box from
  // firing a request on every keystroke.
  $effect(() => {
    if (!open) return;
    void since;
    untrack(() => load());
  });

  async function load() {
    try {
      const res = await api.state(storyId);
      stats = res.state.stats ?? {};
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'Could not read the sheet';
    }
  }

  async function roll() {
    busy = true;
    note = '';
    last = null;
    try {
      const res = await api.check(storyId, { dc, skill: skill.trim() || undefined });
      if (res.status !== 'committed' || !res.result) {
        note = res.reason || 'The roll was refused.';
      } else {
        last = res.result;
      }
    } catch (e) {
      note = e instanceof ApiError ? e.message : 'The roll did not happen';
    } finally {
      busy = false;
    }
  }

  /** Helpers so no bare `<` survives in markup, which the parser reads as a tag. */
  function signed(v: number): string {
    return v > 0 ? `+${v}` : `${v}`;
  }

  function negative(v: number): boolean {
    return v < 0;
  }

  /** "d20 14 +6 sheet = 20 vs DC 15 — success" in as few words as possible. */
  function verdict(r: CheckResult): string {
    const parts = [`d20 ${r.rolls[0]}`];
    if (r.bonus) parts.push(`${r.bonus > 0 ? '+' : '−'}${Math.abs(r.bonus)}`);
    if (r.source === 'sheet') parts.push('from the sheet');
    else if (r.source === 'untrained') parts.push('untrained');
    parts.push(`vs DC ${r.dc}`);
    return parts.join(' ');
  }

</script>

<section class="roll">
  <button class="head" onclick={() => (open = !open)} aria-expanded={open}>
    <span class="title">Test your luck</span>
    <span class="dim">{Object.keys(stats).length ? `${Object.keys(stats).length} skills` : 'no sheet yet'}</span>
    <span class="chev" aria-hidden="true">{open ? '▾' : '▸'}</span>
  </button>

  {#if open}
    <div class="body">
      <p class="dim tiny">
        The Server rolls. A skill written on this story decides the modifier — typing a bigger
        number will not buy you anything.
      </p>

      {#if Object.keys(stats).length === 0}
        <p class="dim tiny">Nothing is on the sheet yet, so every roll is untrained.</p>
      {:else}
        <ul class="sheet">
          {#each Object.entries(stats) as [name, value] (name)}
            <li>
              <button class="pick" onclick={() => (skill = name)}>{name}</button>
              <span class:neg={negative(value)}>{signed(value)}</span>
            </li>
          {/each}
        </ul>
      {/if}

      <form
        class="do"
        onsubmit={(e) => {
          e.preventDefault();
          roll();
        }}
      >
        <input
          type="text"
          list="story-skills"
          placeholder="skill"
          bind:value={skill}
          maxlength="80"
        />
        <datalist id="story-skills">
          {#each Object.keys(stats) as name (name)}
            <option value={name}></option>
          {/each}
        </datalist>
        <input type="number" bind:value={dc} min="1" max="1000" aria-label="difficulty" />
        <button type="submit" class="go" disabled={busy}>Roll</button>
      </form>

      {#if note}
        <p class="dim tiny">{note}</p>
      {/if}

      {#if last}
        <p class="result" class:won={last.success}>
          <strong>{last.success ? 'it works' : 'it does not'}</strong>
          <span>{last.skill ?? 'a plain roll'} · {verdict(last)} · total {last.total + last.bonus}</span>
        </p>
        {#if last.note}
          <p class="dim tiny">{last.note}</p>
        {/if}
      {/if}
    </div>
  {/if}
</section>

<style>
  .roll {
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
  .sheet {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .sheet li {
    display: flex;
    align-items: baseline;
    gap: 4px;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 2px 4px 2px 10px;
    font-size: 0.76rem;
    color: var(--text-dim);
  }
  .sheet li span.neg {
    color: var(--warn);
  }
  .pick {
    background: transparent;
    border: 0;
    color: var(--text);
    font-size: 0.76rem;
    cursor: pointer;
    padding: 0;
  }
  .do {
    display: flex;
    gap: 6px;
  }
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
  input[type='number'] {
    width: 5.5rem;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text);
    padding: 8px 10px;
    font-size: 0.86rem;
  }
  .go {
    padding: 8px 14px;
    font-size: 0.86rem;
  }
  .result {
    margin: 0;
    display: grid;
    gap: 2px;
    padding: 9px 11px;
    border-left: 2px solid var(--border);
    font-size: 0.84rem;
  }
  .result.won {
    border-left-color: var(--accent);
  }
  .result span {
    color: var(--text-dim);
    font-size: 0.74rem;
  }
  .tiny {
    font-size: 0.72rem;
    margin: 0;
  }
</style>
