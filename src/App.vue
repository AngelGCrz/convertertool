<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { tools } from './tools';

const route = useRoute();
const menuOpen = ref(false);
watch(() => route.fullPath, () => (menuOpen.value = false));

// Herramientas agrupadas por categoría para el menú
const groups = computed(() => {
  const map = new Map<string, typeof tools>();
  for (const t of tools) map.set(t.category, [...(map.get(t.category) ?? []), t]);
  return [...map];
});
</script>

<template>
  <div class="shell">
    <aside class="sidebar" :class="{ open: menuOpen }">
      <div class="brand-row">
        <RouterLink class="brand" to="/">Herramientas DPI</RouterLink>
        <button class="menu-btn" type="button" :aria-expanded="menuOpen" aria-controls="main-nav" @click="menuOpen = !menuOpen">
          {{ menuOpen ? 'Cerrar' : 'Menú' }}
        </button>
      </div>
      <nav id="main-nav" aria-label="Herramientas">
        <RouterLink class="nav-link" to="/" exact-active-class="active">Inicio</RouterLink>
        <div v-for="[cat, items] in groups" :key="cat" class="group">
          <div class="group-title">{{ cat }}</div>
          <RouterLink v-for="t in items" :key="t.id" class="nav-link" :to="{ name: t.id }" active-class="active">
            {{ t.name }}
          </RouterLink>
        </div>
      </nav>
    </aside>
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
.shell { display: grid; grid-template-columns: 240px minmax(0, 1fr); min-height: 100vh; }
.sidebar {
  border-right: 1px solid var(--line); background: var(--surface);
  padding: 24px 16px; position: sticky; top: 0; height: 100vh; overflow-y: auto;
  display: flex; flex-direction: column; gap: 20px;
}
.brand-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.brand { font-family: var(--font-display); font-weight: 700; font-size: 18px; color: var(--fg); text-decoration: none; }
.menu-btn { display: none; font: 600 14px/1 var(--font-body); padding: 8px 12px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface); color: var(--fg); cursor: pointer; }
nav { display: flex; flex-direction: column; gap: 16px; }
.group { display: flex; flex-direction: column; gap: 2px; }
.group-title { font-family: var(--font-mono); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); padding: 0 10px 4px; }
.nav-link { display: block; padding: 8px 10px; border-radius: 8px; color: var(--fg); text-decoration: none; font-size: 14px; }
.nav-link:hover { background: var(--surface-2); }
.nav-link.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.nav-link:focus-visible, .menu-btn:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }

.content {
  padding-block: 32px 64px;
  padding-left: max(16px, env(safe-area-inset-left, 0px));
  padding-right: max(16px, env(safe-area-inset-right, 0px));
}
.content > :deep(*) { max-width: 920px; margin: 0 auto; }

@media (max-width: 860px) {
  .shell { grid-template-columns: minmax(0, 1fr); }
  .sidebar { position: static; height: auto; border-right: 0; border-bottom: 1px solid var(--line); padding: 12px 16px; gap: 12px; }
  .menu-btn { display: inline-block; }
  nav { display: none; }
  .sidebar.open nav { display: flex; }
  .content { padding-top: 24px; }
}
</style>
