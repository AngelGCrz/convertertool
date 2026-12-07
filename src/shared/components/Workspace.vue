<script setup lang="ts">
// Espacio de trabajo al estilo de TexturePacker: barra de herramientas arriba, lista a la izquierda, contenido en
// el centro, ajustes a la derecha y barra de estado abajo. En pantallas estrechas las columnas se apilan.
defineSlots<{
  toolbar(): unknown;
  /** Bajo la barra: progreso, avisos */
  banner?(): unknown;
  list?(): unknown;
  default(): unknown;
  inspector?(): unknown;
  status?(): unknown;
}>();
</script>

<template>
  <div class="ws-app">
    <header class="ws-bar">
      <slot name="toolbar" />
    </header>
    <div v-if="$slots.banner" class="ws-banner">
      <slot name="banner" />
    </div>
    <div class="ws" :class="{ 'no-list': !$slots.list, 'no-insp': !$slots.inspector }">
      <aside v-if="$slots.list" class="ws-list">
        <slot name="list" />
      </aside>
      <main class="ws-main">
        <slot />
      </main>
      <aside v-if="$slots.inspector" class="ws-insp">
        <slot name="inspector" />
      </aside>
    </div>
    <footer v-if="$slots.status" class="ws-status">
      <slot name="status" />
    </footer>
  </div>
</template>

<style scoped>
.ws-app { height: calc(100vh - var(--appbar-h, 0px)); min-height: 560px; display: flex; flex-direction: column; background: var(--bg); }
.ws-bar {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 8px 12px; background: var(--surface); border-bottom: 1px solid var(--line);
}
.ws-banner { display: flex; flex-direction: column; }
.ws { flex: 1; min-height: 0; display: grid; grid-template-columns: 300px minmax(0, 1fr) 340px; }
.ws.no-list { grid-template-columns: minmax(0, 1fr) 340px; }
.ws.no-insp { grid-template-columns: 300px minmax(0, 1fr); }
.ws.no-list.no-insp { grid-template-columns: minmax(0, 1fr); }
.ws-list, .ws-insp { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: auto; background: var(--panel); }
.ws-list { border-right: 1px solid var(--line); }
.ws-insp { border-left: 1px solid var(--line); }
.ws-main { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: auto; }
.ws-status {
  display: flex; align-items: center; gap: 4px 16px; flex-wrap: wrap;
  padding: 6px 12px; background: var(--surface); border-top: 1px solid var(--line); font-size: 12px; color: var(--muted);
}

/* Tableta: lista y contenido lado a lado, ajustes debajo; la página crece y se desplaza entera */
@media (max-width: 1180px) {
  .ws-app { height: auto; }
  .ws, .ws.no-list, .ws.no-insp { grid-template-columns: 260px minmax(0, 1fr); }
  .ws.no-list { grid-template-columns: minmax(0, 1fr); }
  .ws-insp { grid-column: 1 / -1; border-left: 0; border-top: 1px solid var(--line); }
  .ws-main { min-height: 600px; overflow: visible; }
  .ws-list { max-height: 640px; }
}
/* Móvil: una columna */
@media (max-width: 760px) {
  .ws, .ws.no-list, .ws.no-insp { grid-template-columns: minmax(0, 1fr); }
  .ws-list { border-right: 0; border-bottom: 1px solid var(--line); max-height: 320px; }
  .ws-main { min-height: 0; }
}
</style>
