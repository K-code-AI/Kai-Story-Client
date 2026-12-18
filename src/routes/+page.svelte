<script lang="ts">
  import { goto } from '$app/navigation';
  import { api, ApiError, type SystemInfo } from '#lib/api';
  import { saveSession, serverUrl, currentUser, authToken } from '#lib/config';
  import { socket } from '#lib/ws';
  import { onMount } from 'svelte';

  let server = '';
  let username = '';
  let password = '';
  let busy = false;
  let error = '';
  let info: SystemInfo | null = null;

  /** The Server's own admin door — the Server names it, since a proxied
   *  dev client cannot guess the port the Server actually listens on. */
  $: adminUrl = info?.admin_url || `${(server || '').trim().replace(/\/+$/, '')}/admin`;

  /** What the Server is not yet able to answer at, in its own words. */
  $: notReady =
    info && !info.has_users
      ? 'This Kai has no accounts yet — its owner creates the first one at /admin.'
      : info && !info.setup_complete
        ? 'This Kai is part-way through its setup — its owner finishes it at /admin.'
        : '';

  onMount(() => {
    server = $serverUrl || window.location.origin;
    if ($authToken) goto('/stories');
    else void probe(); // so "nobody can sign in yet" is said before it is asked
  });

  async function probe() {
    error = '';
    info = null;
    serverUrl.set(server.trim());
    serverUrl.save(server.trim());
    try {
      info = await api.systemInfo();
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Cannot reach Server';
    }
  }

  async function login() {
    busy = true;
    error = '';
    try {
      const res = await api.login(username.trim(), password);
      if (!res.access_token) throw new ApiError('no_token', 'Server did not issue a token', 0);
      saveSession(res.access_token, res.user);
      socket.connect();
      goto('/stories');
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Login failed';
    } finally {
      busy = false;
    }
  }
</script>

<div class="page">
  <header>
    <div class="logo">✦</div>
    <h1>Kai-Story</h1>
    <p class="dim">Your stories, your machine, your rules.</p>
  </header>

  <form
    on:submit|preventDefault={login}
    class="card"
    autocomplete="on"
  >
    <label class="field">
      <span class="dim">Server</span>
      <input
        type="url"
        placeholder="http://192.168.1.20:8300"
        bind:value={server}
        on:change={probe}
      />
    </label>
    <button type="button" class="probe" on:click={probe} disabled={busy}>
      {info ? `Connected — ${info.name} ${info.version}` : 'Check connection'}
    </button>
    {#if notReady}
      <p class="not-ready">
        {notReady}
        <a href={adminUrl} target="_blank" rel="noopener">Open the setup page</a>
      </p>
    {/if}

    <label class="field">
      <span class="dim">Username</span>
      <input type="text" bind:value={username} autocomplete="username" />
    </label>
    <label class="field">
      <span class="dim">Password</span>
      <input type="password" bind:value={password} autocomplete="current-password" />
    </label>

    {#if error}<p class="error-text">{error}</p>{/if}

    <button type="submit" class="primary" disabled={busy || !username || !password}>
      {busy ? 'Signing in…' : 'Sign in'}
    </button>
  </form>
</div>

<style>
  .page {
    max-width: 420px;
    margin: 0 auto;
    padding: 48px 20px 24px;
  }
  header {
    text-align: center;
    margin-bottom: 28px;
  }
  .logo {
    font-size: 2.4rem;
  }
  h1 {
    margin: 4px 0 2px;
    font-weight: 650;
  }
  .field {
    display: block;
    margin: 12px 0;
  }
  .field span {
    display: block;
    font-size: 0.8rem;
    margin-bottom: 4px;
  }
  .probe {
    width: 100%;
    background: transparent;
    border: 1px dashed var(--border);
    color: var(--text-dim);
    border-radius: var(--radius);
    padding: 8px;
    margin: 2px 0 10px;
    font-size: 0.85rem;
  }
  .not-ready {
    font-size: 0.82rem;
    border-left: 2px solid var(--border);
    padding: 6px 10px;
    margin: 0 0 12px;
    color: var(--text);
  }
</style>
