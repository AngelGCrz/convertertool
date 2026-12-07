<script setup lang="ts">
import { tools } from '@/tools';
</script>

<template>
  <div class="home">
    <header class="tool-header">
      <div class="kicker">Herramientas DPI</div>
      <h1>¿Qué quieres hacer?</h1>
      <p class="lead">Herramientas para preparar recursos del juego.</p>
    </header>
    <ul class="cards">
      <li v-for="t in tools" :key="t.id">
        <RouterLink class="card panel" :to="{ name: t.id }">
          <span class="cat">{{ t.category }}</span>
          <b>{{ t.name }}</b>
          <span class="desc">{{ t.description }}</span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.home { display: flex; flex-direction: column; gap: 24px; max-width: 920px; margin: 0 auto; padding: 32px 16px 64px; }
.cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.card { display: flex; flex-direction: column; gap: 4px; padding: 16px 18px; color: inherit; text-decoration: none; height: 100%; }
.card:hover { border-color: var(--accent); }
.card:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.cat { font-family: var(--font-mono); font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--accent); }
b { font-family: var(--font-display); font-size: 17px; }
.desc { color: var(--muted); font-size: 14px; }
</style>
