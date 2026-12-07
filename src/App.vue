<script setup lang="ts">
import { theme, toggleTheme } from './shared/theme';
import { tools } from './tools';

const themeLabel = () => (theme.value === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
</script>

<template>
  <div class="shell">
    <header class="appbar">
      <RouterLink class="brand" to="/">
        <span class="logo" aria-hidden="true">K2</span>
        Herramientas DPI
      </RouterLink>
      <nav aria-label="Herramientas">
        <RouterLink class="nav-link" to="/" exact-active-class="active">Inicio</RouterLink>
        <RouterLink v-for="t in tools" :key="t.id" class="nav-link" :to="{ name: t.id }" active-class="active">
          {{ t.name }}
        </RouterLink>
      </nav>
      <button class="theme" type="button" :aria-label="themeLabel()" :title="themeLabel()" @click="toggleTheme">
        <svg v-if="theme === 'dark'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        </svg>
      </button>
    </header>
    <main class="content">
      <RouterView v-slot="{ Component }">
        <KeepAlive>
          <component :is="Component" />
        </KeepAlive>
      </RouterView>
    </main>
  </div>
</template>

<style scoped>
.shell { --appbar-h: 49px; min-height: 100vh; display: flex; flex-direction: column; }
.appbar {
  height: var(--appbar-h); display: flex; align-items: center; gap: 16px; padding: 0 12px;
  background: var(--surface); border-bottom: 1px solid var(--line); position: sticky; top: 0; z-index: 10;
}
.brand { display: inline-flex; align-items: center; gap: 10px; font-family: var(--font-display); font-weight: 700; font-size: 15px; color: var(--fg); text-decoration: none; white-space: nowrap; }
.logo { width: 26px; height: 26px; border-radius: 7px; background: var(--accent); color: var(--accent-fg); display: grid; place-items: center; font-size: 12px; }
nav { display: flex; gap: 2px; flex: 1; min-width: 0; overflow-x: auto; }
.nav-link { padding: 6px 10px; border-radius: 8px; color: var(--muted); text-decoration: none; font-size: 14px; white-space: nowrap; }
.nav-link:hover { background: var(--surface-2); color: var(--fg); }
.nav-link.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.theme { width: 36px; height: 36px; display: grid; place-items: center; border-radius: 8px; border: 1px solid var(--line); background: transparent; color: var(--fg); cursor: pointer; flex: none; }
.theme svg { width: 18px; height: 18px; }
.theme:hover { border-color: var(--accent); }
.nav-link:focus-visible, .theme:focus-visible, .brand:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.content { flex: 1; min-width: 0; }

@media (max-width: 760px) {
  .brand { font-size: 0; gap: 0; }
  .appbar { gap: 8px; }
}
</style>
