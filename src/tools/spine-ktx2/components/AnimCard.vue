<script setup lang="ts">
import { computed } from 'vue';
import { fmtMB, fmtSize } from '@/shared/format';
import { basename } from '@/shared/paths';
import { overLimit, summarize, type MemWarning as MemWarningData } from '../stats';
import type { AtlasPage, PageStatus, SpineAnim } from '../types';
import MemWarning from './MemWarning.vue';

const props = defineProps<{
  anim: SpineAnim;
  /** Si no se puede abrir el visor, el motivo */
  playBlocked: string | null;
  /** Ya hay versión KTX2 para comparar */
  canCompare: boolean;
  /** Se está convirtiendo algo (desactiva el botón Convertir) */
  busy: boolean;
  /** Si no se puede convertir todavía (faltan opciones de Texture), el motivo */
  convertBlocked: string | null;
  /** Mostrar su propio botón Convertir (con una sola animación sobra: ya está el general) */
  showConvert?: boolean;
  /** Aviso de memoria (solo cuando hay varias animaciones; con una va en el resumen) */
  memWarning?: MemWarningData | null;
}>();
const emit = defineEmits<{ play: []; convert: [] }>();

const pending = computed(() => props.anim.pages.filter((p) => p.status === 'ready').length);

const CHIPS: Record<PageStatus, [cls: string, label: string]> = {
  ready: ['ready', 'Lista'],
  working: ['work', 'Convirtiendo…'],
  converted: ['ok', 'Convertida'],
  keep: ['warn', 'Se queda igual'],
  skip: ['ok', 'Ya es KTX2'],
  missing: ['bad', 'Falta imagen'],
  bad: ['bad', 'Error'],
};

const MEM_CHIPS: Record<MemWarningData['state'], [cls: string, label: string]> = {
  convert: ['warn', 'Pesa demasiado'],
  still: ['bad', 'Pesa demasiado'],
  done: ['ok', 'Peso correcto'],
};

/**
 * Peso neutro para las que no pasan el límite (las que lo pasan ya llevan su aviso). Tras convertir,
 * "antes → ahora". Nada si ya eran todas KTX2.
 */
const weight = computed(() => {
  const a = props.anim;
  if (overLimit(a) || a.pages.every((p) => p.status === 'skip')) return null;
  const s = summarize([a]);
  return s.converted ? `${fmtMB(s.memBefore)} → ${fmtMB(s.memAfter)}` : fmtMB(s.memBefore);
});

const extras = computed(() =>
  props.anim.extras.length ? `+ ${props.anim.extras.map((e) => basename(e.path)).join(', ')}` : 'Sin .json en la carpeta',
);

function dims(p: AtlasPage): string {
  const parts: string[] = [];
  if (p.w) {
    let s = `${p.w}×${p.h}`;
    if (p.target && (p.status === 'ready' || p.status === 'converted' || p.status === 'working')) {
      s += `  →  ${p.target.w}×${p.target.h} KTX2`;
    }
    parts.push(s);
    if (p.status === 'converted' && p.out) parts.push(fmtSize(p.out.byteLength));
  }
  if (p.note) parts.push(p.note);
  return parts.join('  ·  ');
}
</script>

<template>
  <article class="panel">
    <div class="anim-head">
      <div>
        <h3>
          {{ anim.name }}
          <span v-if="memWarning" class="chip" :class="MEM_CHIPS[memWarning.state][0]">{{ MEM_CHIPS[memWarning.state][1] }}</span>
          <span v-else-if="weight" class="chip weight" title="Memoria que ocupa en el móvil">{{ weight }}</span>
        </h3>
        <div class="path">{{ anim.atlasPath }}</div>
      </div>
      <div class="head-right">
        <div class="extra">{{ extras }}</div>
        <button
          v-if="pending && showConvert"
          class="btn small"
          type="button"
          :disabled="busy || !!convertBlocked"
          :title="convertBlocked ?? undefined"
          @click="emit('convert')"
        >
          Convertir {{ pending === 1 ? '1 imagen' : `${pending} imágenes` }}
        </button>
        <button
          class="btn play"
          type="button"
          :disabled="!!playBlocked"
          :title="playBlocked ?? (canCompare ? 'Comparar original y KTX2' : 'Ver la animación original')"
          @click="emit('play')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          {{ canCompare ? 'Comparar' : 'Ver' }}
        </button>
      </div>
    </div>
    <MemWarning
      v-if="memWarning"
      class="mem"
      :warning="memWarning"
      :pending="pending"
      :busy="busy"
      :convert-blocked="convertBlocked"
      @convert="emit('convert')"
    />
    <p v-if="playBlocked" class="blocked">{{ playBlocked }}</p>
    <ul class="pages">
      <li v-for="p in anim.pages" :key="p.name" class="page">
        <div class="thumb"><img v-if="p.thumb" :src="p.thumb" alt=""></div>
        <div class="info">
          <div class="pname">{{ p.status === 'converted' ? `${p.base}.ktx2` : p.name }}</div>
          <div class="pdims">{{ dims(p) }}</div>
        </div>
        <span class="chip" :class="CHIPS[p.status][0]">{{ CHIPS[p.status][1] }}</span>
      </li>
    </ul>
  </article>
</template>

<style scoped>
.anim-head { display: flex; justify-content: space-between; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
.anim-head h3 .chip { font-family: var(--font-body); vertical-align: 2px; margin-left: 6px; }
.chip.weight { background: var(--surface-2); color: var(--muted); font-weight: 500; font-variant-numeric: tabular-nums; }
.anim-head h3 { margin: 0; font-family: var(--font-display); font-size: 17px; }
.path { font-family: var(--font-mono); font-size: 12px; color: var(--muted); word-break: break-all; }
.head-right { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.extra { font-size: 13px; color: var(--muted); }
.play, .small { padding: 7px 12px; font-size: 14px; }
.play svg { width: 16px; height: 16px; fill: currentColor; }
.mem { border-radius: 0; border-bottom: 1px solid var(--line); }
.blocked { margin: 0; padding: 6px 16px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line); }
.pages { list-style: none; margin: 0; padding: 0; }
.page { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 10px 16px; }
.page + .page { border-top: 1px solid var(--line); }
.thumb {
  width: 56px; height: 56px; border-radius: 6px; border: 1px solid var(--line);
  background: repeating-conic-gradient(var(--checker-a) 0 25%, var(--checker-b) 0 50%) 0 0 / 12px 12px;
  display: grid; place-items: center; overflow: hidden;
}
.thumb img { max-width: 100%; max-height: 100%; }
.info { min-width: 0; }
.pname { font-family: var(--font-mono); font-size: 14px; word-break: break-all; }
.pdims { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; white-space: pre-wrap; }
@media (max-width: 640px) {
  .page { grid-template-columns: 44px minmax(0, 1fr); }
  .page .chip { grid-column: 2; justify-self: start; }
  .thumb { width: 44px; height: 44px; }
}
</style>
