<script setup lang="ts">
// Centro del conversor: la animación elegida, con sus avisos y sus páginas (o el reproductor, en el hueco).
import { computed } from 'vue';
import { fmtSize } from '@/shared/format';
import { blendSummary, layersNote } from '@/shared/spine/blend';
import { blendAdvice, fadedNote } from '../blendAdvice';
import type { AlphaMode } from '../settings';
import { memWarning } from '../stats';
import type { AtlasPage, PageStatus, SpineAnim } from '../types';
import MemWarning from './MemWarning.vue';

type DetailView = 'pages' | 'anim';

const props = defineProps<{
  anim: SpineAnim;
  /** Si no se puede reproducir, el motivo */
  playBlocked: string | null;
  /** Ya hay versión KTX2 para comparar */
  canCompare: boolean;
  /** Se está convirtiendo algo (desactiva Convertir) */
  busy: boolean;
  /** Si no se puede convertir todavía (faltan opciones de Texture), el motivo */
  convertBlocked: string | null;
  /** Mostrar su propio botón Convertir (con una sola animación sobra: ya está el general) */
  showConvert: boolean;
  /** Transparency handling de la animación: con el que se convirtió, o el elegido (para avisar si no sirve para Multiply/Screen) */
  alpha: AlphaMode | null;
  /** Optimizar para Pixi marcado */
  forGame: boolean;
  /** Ya convertida, pero con opciones distintas de las elegidas ahora */
  stale: boolean;
  view: DetailView;
}>();
const emit = defineEmits<{ convert: []; 'update:view': [view: DetailView] }>();

const pending = computed(() => props.anim.pages.filter((p) => p.status === 'ready').length);
/** Lo que convierte su botón: las pendientes, y si se convirtió con otras opciones, también las convertidas */
const toConvert = computed(() => pending.value + (props.stale ? props.anim.pages.filter((p) => p.status === 'converted').length : 0));
const warning = computed(() => memWarning(props.anim));

const CHIPS: Record<PageStatus, [cls: string, label: string]> = {
  ready: ['ready', 'Lista'],
  working: ['work', 'Convirtiendo…'],
  converted: ['ok', 'Convertida'],
  keep: ['warn', 'Se queda igual'],
  skip: ['ok', 'Ya es KTX2'],
  missing: ['bad', 'Falta imagen'],
  bad: ['bad', 'Error'],
};

const blends = computed(() => (props.anim.info ? blendSummary(props.anim.info) : ''));
const layers = computed(() => (props.anim.info ? layersNote(props.anim.info) : ''));
/** Lo que se verá mal en el juego con este Transparency handling */
const blendWarn = computed(() => blendAdvice(props.anim.info, props.alpha, props.forGame)?.text ?? '');
const faded = computed(() => fadedNote(props.anim.info));

function dims(p: AtlasPage): string {
  const parts: string[] = [];
  if (p.w) {
    let s = `${p.w}×${p.h}`;
    if (p.target && (p.status === 'ready' || p.status === 'converted' || p.status === 'working')) s += `  →  ${p.target.w}×${p.target.h} KTX2`;
    parts.push(s);
    if (p.status === 'converted' && p.out) parts.push(fmtSize(p.out.byteLength));
  }
  return parts.join('  ·  ');
}
</script>

<template>
  <section class="detail" :aria-label="`Animación ${anim.name}`">
    <div class="head">
      <div class="title">
        <h2>{{ anim.name }}</h2>
        <span class="path">{{ anim.atlasPath }}</span>
        <span v-if="blends" class="path" title="Modos de mezcla de los slots (cuántos slots usan cada uno)">Mezcla: {{ blends }}</span>
      </div>
      <div class="actions">
        <button
          v-if="toConvert && (showConvert || stale)"
          class="btn small"
          type="button"
          :disabled="busy || !!convertBlocked"
          :title="convertBlocked ?? (stale ? 'Vuelve a convertir esta animación con las opciones elegidas ahora' : undefined)"
          @click="emit('convert')"
        >
          {{ stale ? 'Volver a convertir con estas opciones' : `Convertir ${pending === 1 ? '1 imagen' : `${pending} imágenes`}` }}
        </button>
        <div class="seg" role="group" aria-label="Vista">
          <button type="button" :aria-pressed="view === 'pages'" @click="emit('update:view', 'pages')">Páginas</button>
          <button
            type="button"
            :aria-pressed="view === 'anim'"
            :disabled="!!playBlocked"
            :title="playBlocked ?? (canCompare ? 'Comparar original y KTX2' : 'Ver la animación original')"
            @click="emit('update:view', 'anim')"
          >
            {{ canCompare ? 'Comparar' : 'Animación' }}
          </button>
        </div>
      </div>
    </div>

    <!-- En el reproductor el aviso de capas va con su casilla Ocultar -->
    <p v-if="layers && view === 'pages'" class="note layers">{{ layers }}</p>
    <MemWarning
      v-if="warning"
      class="note mem"
      :warning="warning"
      :pending="pending"
      :busy="busy"
      :convert-blocked="convertBlocked"
      @convert="emit('convert')"
    />
    <p v-if="blendWarn" class="note bad">{{ blendWarn }}</p>
    <p v-if="faded && view === 'pages'" class="note muted">{{ faded }}</p>
    <p v-if="playBlocked && view === 'pages'" class="note muted">{{ playBlocked }}</p>

    <slot v-if="view === 'anim'" />
    <ul v-else class="pages">
      <li v-for="p in anim.pages" :key="p.name" class="page">
        <div class="thumb">
          <img v-if="p.thumb" :src="p.thumb" alt="">
          <span class="chip" :class="CHIPS[p.status][0]">{{ CHIPS[p.status][1] }}</span>
        </div>
        <div class="info">
          <b>{{ p.status === 'converted' ? `${p.base}.ktx2` : p.name }}</b>
          <span class="dims">{{ dims(p) }}</span>
          <span v-if="p.note" class="pnote">{{ p.note }}</span>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.detail { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; padding: 10px 16px; border-bottom: 1px solid var(--line); background: var(--surface); }
.title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 12px; min-width: 0; }
h2 { margin: 0; font-family: var(--font-display); font-size: 17px; overflow-wrap: anywhere; }
.path { font-family: var(--font-mono); font-size: 11px; color: var(--muted); overflow-wrap: anywhere; }
.actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.seg button:disabled { opacity: .5; cursor: not-allowed; }

.note { margin: 0; padding: 8px 16px; font-size: 13px; border-bottom: 1px solid var(--line); }
.note.mem { border-radius: 0; }
.layers { background: var(--accent-soft); color: var(--fg); }
.bad { background: var(--bad-soft); color: var(--bad); font-weight: 600; }
.muted { color: var(--muted); }

.pages { list-style: none; margin: 0; padding: 16px; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; align-content: start; overflow: auto; flex: 1; }
.page { display: flex; flex-direction: column; border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; background: var(--surface); }
.thumb {
  position: relative; height: 190px; display: grid; place-items: center; padding: 12px;
  background: repeating-conic-gradient(var(--checker-a) 0 25%, var(--checker-b) 0 50%) 0 0 / 16px 16px;
}
.thumb img { max-width: 100%; max-height: 100%; object-fit: contain; }
.thumb .chip { position: absolute; top: 10px; right: 10px; }
.info { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; min-width: 0; }
.info b { font-family: var(--font-mono); font-weight: 500; font-size: 13px; overflow-wrap: anywhere; }
.dims { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; white-space: pre-wrap; }
.pnote { font-size: 12px; color: var(--warn); }
@media (max-width: 760px) {
  .pages { grid-template-columns: minmax(0, 1fr); padding: 12px; }
}
</style>
