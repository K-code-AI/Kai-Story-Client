<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { api, ApiError, type StoryList } from '#lib/api';
  import { authToken, currentUser } from '#lib/config';
  import { socket } from '#lib/ws';

  const connState = socket.state;

  let stories: StoryList = { items: [], total: 0 };
  let loading = true;
  let error = '';

  onMount(() => {
    if (!$authToken) {
      goto('/');
      return;
    }
    socket.connect();
    load();
  });

  async function load() {
    loading = true;
    error = '';
    try {
      stories = await api.stories();
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Failed to load stories';
      if (e instanceof ApiError && e.status === 401) {
        goto('/');
      }
    } finally {
      loading = false;
    }
  }
</script>

<div class="page">
  <header>
    <h1>Stories</h1>
    <span class="dot" data-open={$connState} title="Server connection"></span>
  </header>

  {#if loading}
    <p class="dim">Loading…</p>
  {:else if error}
    <p class="error-text">{error}</p>
    <button class="probe" on:click={load}>Retry</button>
  {:else if stories.total === 0}
    <div class="empty">
      <div class="empty-icon">✦</div>
      <p class="dim">No stories yet.</p>
      <p class="dim small">
        Stories will appear here once the Server is set up and a world is
        born. Signed in as <strong>{$currentUser?.username}</strong>.
      </p>
    </div>
  {:else}
    <ul>
      {#each stories.items as story}
        <li class="card">{JSON.stringify(story)}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .page {
    max-width: 640px;
    margin: 0 auto;
    padding: 24px 16px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  h1 {
    margin: 0;
    font-size: 1.4rem;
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
  .empty {
    text-align: center;
    padding: 64px 12px;
  }
  .empty-icon {
    font-size: 2.6rem;
    opacity: 0.6;
  }
  .small {
    font-size: 0.85rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 10px;
  }
  .probe {
    background: transparent;
    border: 1px dashed var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 8px 14px;
  }
</style>
