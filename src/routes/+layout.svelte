<script lang="ts">
  import '../app.css';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { authToken, loadConfig } from '#lib/config';
  import { socket } from '#lib/ws';

  loadConfig();

  onMount(() => {
    if ($authToken) {
      socket.connect();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      }
    }
  });

  const nav = [
    { href: '/stories', label: 'Stories', icon: '✦' },
    // Between your own stories and the cast: this is where other people's
    // stories are, and where a story of yours goes to be seen.
    { href: '/discover', label: 'Discover', icon: '◈' },
    { href: '/characters', label: 'Cast', icon: '❖' },
    // A world is the thing a story stands on, and the one library a player is
    // most likely to arrive with already written.
    { href: '/worlds', label: 'Worlds', icon: '◍' },
    { href: '/settings', label: 'Settings', icon: '⚙' }
  ];

  $: isLogin = page.url.pathname === '/' || page.url.pathname === '/login';
</script>

<div class="shell">
  <main>
    <slot />
  </main>

  {#if !isLogin}
    <nav>
      {#each nav as item}
        <a href={item.href} class:active={page.url.pathname.startsWith(item.href)}>
          <span class="icon">{item.icon}</span>
          <span>{item.label}</span>
        </a>
      {/each}
    </nav>
  {/if}
</div>

<style>
  .shell {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }
  main {
    flex: 1;
    padding-bottom: 76px; /* room for nav */
  }
  nav {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    background: var(--bg-raised);
    border-top: 1px solid var(--border);
    padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
  }
  nav a {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 8px;
    color: var(--text-dim);
    font-size: 0.78rem;
    border-radius: 10px;
  }
  nav a.active {
    color: var(--text);
  }
  .icon {
    font-size: 1.15rem;
  }
</style>
