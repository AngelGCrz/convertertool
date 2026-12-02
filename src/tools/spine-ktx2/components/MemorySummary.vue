<script setup lang="ts">
import { computed } from 'vue';
import { fmtMB } from '@/shared/format';
import { MEM_LIMIT, memWarning, type Summary } from '../stats';
import type { SpineAnim } from '../types';
import MemWarning from './MemWarning.vue';

const props = defineProps<{ summary: Summary; anims: SpineAnim[] }>();

/** Con una sola animación el aviso va aquí; con varias, en cada tarjeta (aquí solo se cuentan). */
const single = computed(() => (props.anims.length === 1 && props.anims[0] ? memWarning(props.anims[0]) : null));
/** Animaciones que aún pesan demasiado (las ya resueltas no cuentan) */
const overCount = computed(() =>
  props.anims.length > 1 ? props.anims.filter((a) => { const w = memWarning(a); return w && w.state !== 'done'; }).length : 0,
);

const ratio = computed(() => {
  const { memBefore, memAfter } = props.summary;
  return memAfter > 0 && memBefore > memAfter ? `${(memBefore / memAfter).toFixed(1).replace('.', ',')} veces menos` : ' ';
});
const detail = computed(() => {
  const s = props.summary;
  const bits = [`${s.toConvert + s.converted} se convierten`];
  if (s.kept) bits.push(`${s.kept} se quedan igual`);
  if (s.problems) bits.push(`${s.problems} con problemas`);
  return bits.join(' · ');
});
</script>

<template>
  <div class="summary panel" aria-live="polite">
    <div>
      <span class="label">Memoria ahora</span>
      <span class="value">{{ fmtMB(summary.memBefore) }}</span>
      <span class="sub">en la GPU del móvil</span>
    </div>
    <div>
      <span class="label">Memoria con KTX2</span>
      <span class="value good">{{ fmtMB(summary.memAfter) }}</span>
      <span class="sub">{{ ratio }}</span>
    </div>
    <div>
      <span class="label">Imágenes</span>
      <span class="value">{{ summary.toConvert + summary.converted }}</span>
      <span class="sub">{{ detail }}</span>
    </div>
    <MemWarning v-if="single" class="wide" :warning="single" />
    <p v-else-if="overCount" class="notice warn wide" role="status">
      {{ overCount === 1 ? '1 animación pesa' : `${overCount} animaciones pesan` }} más de {{ MEM_LIMIT / (1024 * 1024) }} MB.
    </p>
  </div>
</template>

<style scoped>
.summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.summary > div { padding: 16px 18px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.summary > div + div { border-left: 1px solid var(--line); }
.label { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
.value { font-family: var(--font-display); font-size: 26px; font-variant-numeric: tabular-nums; }
.value.good { color: var(--ok); }
.summary > .wide { grid-column: 1 / -1; margin: 0 12px 12px; font-size: 13px; }
.sub { font-size: 13px; color: var(--muted); }
@media (max-width: 640px) {
  .summary { grid-template-columns: minmax(0, 1fr); }
  .summary > div + div { border-left: 0; border-top: 1px solid var(--line); }
  .summary > .wide { grid-column: 1; }
}
</style>
