<script lang="ts">
  import { api, ApiError, type StorySummary } from '#lib/api';

  let {
    story,
    onchanged
  }: { story: StorySummary; onchanged: () => void } = $props();

  let busy = $state(false);
  let note = $state('');
  let error = $state('');

  async function toggle() {
    busy = true;
    error = '';
    try {
      const res = story.published
        ? await api.unpublishStory(story.id)
        : await api.publishStory(story.id);
      // The Server says what shared rather than this file paraphrasing it, so
      // the two can never disagree about what a tap did.
      note = res.message;
      onchanged();
    } catch (e) {
      note = '';
      error = e instanceof ApiError ? e.message : 'Could not reach Kai';
    } finally {
      busy = false;
    }
  }
</script>

<div class="share">
  <button class="share-btn" onclick={toggle} disabled={busy}>
    {busy ? '…' : story.published ? 'Take it off the shelf' : 'Share this story'}
  </button>
  {#if note}
    <span class="note">{note}</span>
  {:else if error}
    <span class="error-text">{error}</span>
  {:else if story.published}
    <span class="dim">
      Out since {story.published_at ? new Date(story.published_at).toLocaleDateString() : 'somewhen'}
    </span>
  {:else}
    <span class="dim">
      Shares the title, premise, genre, tags, cover and your name. Never the pages.
    </span>
  {/if}
</div>

<style>
  .share {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    margin: 0 0 10px;
  }
  .share-btn {
    font: inherit;
    font-size: 13px;
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .share-btn:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .note,
  .dim {
    font-size: 12px;
    opacity: 0.75;
  }
  .note {
    opacity: 1;
  }
</style>
