<script setup lang="ts">
// Botón ⓘ con una viñeta de ayuda: se abre al pasar el ratón, con el foco del teclado o al hacer clic (pantallas
// táctiles), y se cierra con Escape o al hacer clic fuera. La viñeta va al <body> para que no la recorte el panel
// con scroll, y se pone debajo del botón o encima si abajo no cabe.
import { nextTick, onBeforeUnmount, ref, useId } from 'vue';

const props = defineProps<{ /** Texto para lectores de pantalla y el título del botón */ label: string }>();

const WIDTH = 340;
const GAP = 6;
const id = useId();
const open = ref(false);
const pinned = ref(false);
const root = ref<HTMLElement | null>(null);
const btn = ref<HTMLButtonElement | null>(null);
const tip = ref<HTMLElement | null>(null);
const pos = ref<Record<string, string>>({});
let hideTimer = 0;

async function place() {
  if (!btn.value) return;
  const r = btn.value.getBoundingClientRect();
  const width = Math.min(WIDTH, innerWidth - 16);
  const left = Math.max(8, Math.min(r.left - 12, innerWidth - width - 8));
  pos.value = { left: `${left}px`, width: `${width}px`, top: `${r.bottom + GAP}px` };
  await nextTick();
  const h = tip.value?.offsetHeight ?? 0;
  const below = innerHeight - r.bottom - GAP - 8;
  const above = r.top - GAP - 8;
  if (h > below && above > below) {
    pos.value = { ...pos.value, top: `${Math.max(8, r.top - GAP - Math.min(h, above))}px`, maxHeight: `${above}px` };
  } else {
    pos.value = { ...pos.value, maxHeight: `${below}px` };
  }
}

function onDocClick(e: MouseEvent) {
  const t = e.target as Node;
  if (!root.value?.contains(t) && !tip.value?.contains(t)) close();
}
function onScroll(e: Event) {
  if (!tip.value?.contains(e.target as Node)) close();
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close();
}
function show() {
  clearTimeout(hideTimer);
  if (open.value) return;
  open.value = true;
  place();
  addEventListener('scroll', onScroll, true);
  addEventListener('resize', close);
}
function hide() {
  // Un respiro para poder pasar el ratón del botón a la viñeta
  clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    if (!pinned.value) close();
  }, 120);
}
function toggle() {
  if (pinned.value) return close();
  pinned.value = true;
  show();
  document.addEventListener('click', onDocClick, true);
}
function close() {
  clearTimeout(hideTimer);
  pinned.value = false;
  open.value = false;
  document.removeEventListener('click', onDocClick, true);
  removeEventListener('scroll', onScroll, true);
  removeEventListener('resize', close);
}
onBeforeUnmount(close);
</script>

<template>
  <span ref="root" class="infotip" @mouseenter="show" @mouseleave="hide" @keydown="onKey">
    <button
      ref="btn"
      type="button"
      class="i"
      :aria-label="props.label"
      :title="open ? undefined : props.label"
      :aria-expanded="open"
      :aria-describedby="open ? id : undefined"
      @click.prevent.stop="toggle"
      @focus="show"
      @blur="hide"
    >
      i
    </button>
    <Teleport to="body">
      <div v-if="open" :id="id" ref="tip" role="tooltip" class="infotip-pop" :style="pos" @mouseenter="show" @mouseleave="hide">
        <slot />
      </div>
    </Teleport>
  </span>
</template>

<style scoped>
.infotip { display: inline-flex; vertical-align: middle; }
.i {
  width: 16px; height: 16px; padding: 0; border-radius: 50%; border: 1px solid var(--muted);
  background: transparent; color: var(--muted); font: italic 600 11px/1 Georgia, serif; cursor: help;
  display: inline-grid; place-items: center;
}
.i:hover, .i[aria-expanded="true"] { border-color: var(--accent); color: var(--accent); }
.i:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.infotip-pop {
  position: fixed; z-index: 1000; overflow: auto;
  padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--surface); color: var(--fg); box-shadow: 0 8px 24px rgb(0 0 0 / .28);
  font-size: 12px; line-height: 1.5; text-align: left;
}
</style>
