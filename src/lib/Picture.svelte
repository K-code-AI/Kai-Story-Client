<script lang="ts">
  import { pictureUrl } from '#lib/api';

  /** A stored picture with the letter tile still underneath it.
   *
   * Every place that shows a character or a story cover wants the same three
   * states — no art, art on its way, art — and the fallback is not decoration.
   * Most of a library has no picture yet, and a broken-image icon blames the
   * reader for a file that was never there, so a failed fetch draws the same
   * tile as a missing ref and says nothing louder.
   *
   * The box belongs to whoever placed it: size and radius come from the
   * `--pic-*` custom properties, which pass through component boundaries that a
   * scoped `<style>` block cannot cross.
   */
  interface Props {
    /** A `data:` ref from the Server, or null for "this one has no art". */
    ref?: string | null;
    /** Whose face this is: the letter on the tile and the alt text. */
    name?: string;
    /** Only when the name would not say it, e.g. a story cover. */
    alt?: string;
  }

  let { ref = null, name = '', alt = '' }: Props = $props();

  let url = $state<string | null>(null);

  $effect(() => {
    let current = true;
    url = null;
    const pending = pictureUrl(ref);
    if (!pending) return;
    void pending.then((resolved) => {
      if (current) url = resolved;
    });
    return () => {
      current = false;
    };
  });

  const letter = $derived(name.trim().slice(0, 1).toUpperCase() || '?');
</script>

{#if url}
  <img class="pic" src={url} alt={alt || name} loading="lazy" />
{:else}
  <span class="pic tile" aria-hidden="true">{letter}</span>
{/if}

<style>
  .pic {
    width: var(--pic-w, 44px);
    height: var(--pic-h, 44px);
    flex: none;
    object-fit: cover;
    border-radius: var(--pic-radius, 8px);
    background: var(--pic-bg, var(--bg-raised));
    border: 1px solid var(--border);
  }
  .tile {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: var(--pic-letter, 1rem);
    font-weight: 700;
    color: var(--text-dim);
  }
</style>
