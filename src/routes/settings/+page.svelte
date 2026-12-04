<script lang="ts">
  import { goto } from '$app/navigation';
  import { api, forgetPictures } from '#lib/api';
  import { authToken, clearSession, currentUser, serverUrl } from '#lib/config';
  import { socket } from '#lib/ws';
  import Images from './Images.svelte';

  let server = $serverUrl ?? '';

  function saveServer() {
    serverUrl.set(server.trim());
    serverUrl.save(server.trim());
  }

  async function signOut() {
    try {
      await api.logout();
    } catch {
      /* token path does not use cookies; best-effort */
    }
    socket.disconnect();
    // Faces are the one cache that outliving the login would be noticed in.
    forgetPictures();
    clearSession();
    goto('/');
  }
</script>

<div class="page">
  <h1>Settings</h1>

  <section class="card">
    <h2>Account</h2>
    <p>{$currentUser?.username} <span class="dim">({$currentUser?.role})</span></p>
    <button class="primary" on:click={signOut}>Sign out</button>
  </section>

  <section class="card">
    <h2>Server</h2>
    <input type="url" bind:value={server} on:change={saveServer} />
    <p class="dim small">
      Appearance, fonts and generation preferences arrive with the story
      systems (M2/M5).
    </p>
  </section>

  <Images />
</div>

<style>
  .page {
    max-width: 560px;
    margin: 0 auto;
    padding: 24px 16px;
  }
  h1 {
    font-size: 1.4rem;
  }
  h2 {
    font-size: 0.95rem;
    margin: 0 0 10px;
    color: var(--text-dim);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  section {
    margin-bottom: 16px;
  }
  .small {
    font-size: 0.82rem;
  }
</style>
