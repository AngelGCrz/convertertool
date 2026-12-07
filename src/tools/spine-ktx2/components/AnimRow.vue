<script setup lang="ts">
// Una animación en la lista de la izquierda: nombre, memoria, páginas, modos de mezcla y el aviso más importante.
import { computed } from 'vue';
import { fmtMB } from '@/shared/format';
import { blendSummary } from '@/shared/spine/blend';
import { memWarning, overLimit, summarize } from '../stats';
import type { SpineAnim } from '../types';

const props = defineProps<{ anim: SpineAnim; selected: boolean; flag: string }>();
const emit = defineEmits<{ select: [] }>();

const mem = computed(() => {
  const a = props.anim;
  const s = summarize([a]);
  const w = memWarning(a);
  const level = w ? (w.state === 'done' ? 'ok' : w.state === 'still' ? 'bad' : 'warn') : 'neutral';
  // Las que ya son KTX2 no se leen (no se convierten): no se sabe su peso aquí
  if (a.pages.every((p) => p.status === 'skip')) return { text: 'KTX2', level: 'ok', over: false };
  return { text: s.converted ? `${fmtMB(s.memBefore)} → ${fmtMB(s.memAfter)}` : fmtMB(s.memBefore), level, over: overLimit(a) };
});
const pages = computed(() => {
  const n = props.anim.pages.length;
  return `${n} ${n === 1 ? 'pág.' : 'págs.'}`;
});
const blends = computed(() => (props.anim.info ? blendSummary(props.anim.info).replace(/ \(\d+\)/g, '') : ''));
</script>

<template>
  <button class="row" :class="{ selected }" type="button" :aria-current="selected ? 'true' : undefined" @click="emit('select')">
    <span class="line">
      <b>{{ anim.name }}</b>
      <span class="mem" :class="mem.level" title="Memoria en GPU">{{ mem.text }}</span>
    </span>
    <span class="meta">{{ pages }}<template v-if="blends"> · {{ blends }}</template></span>
    <span v-if="flag" class="flag">{{ flag }}</span>
  </button>
</template>

<style scoped>
.row {
  display: flex; flex-direction: column; gap: 3px; width: 100%; text-align: left; cursor: pointer;
  padding: 10px 12px 10px 9px; border: 0; border-left: 3px solid transparent; background: transparent; color: var(--fg); font: inherit;
}
.row:hover { background: var(--surface-2); }
.row.selected { border-left-color: var(--accent); background: var(--accent-soft); }
.row:focus-visible { outline: 3px solid var(--accent); outline-offset: -3px; }
.line { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
b { font-family: var(--font-mono); font-weight: 500; font-size: 13px; overflow-wrap: anywhere; }
.mem { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; white-space: nowrap; font-variant-numeric: tabular-nums; background: var(--surface-2); color: var(--muted); }
.mem.ok { background: var(--ok-soft); color: var(--ok); }
.mem.warn { background: var(--warn-soft); color: var(--warn); }
.mem.bad { background: var(--bad-soft); color: var(--bad); }
.meta { font-size: 11px; color: var(--muted); }
.flag { font-size: 11px; color: var(--warn); }
</style>
