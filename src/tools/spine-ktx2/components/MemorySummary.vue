<script setup lang="ts">
// Memoria en GPU de todo lo cargado, para la barra superior: ahora, con KTX2, cuántas pasan del límite y la más pesada.
import { computed } from 'vue';
import { fmtMB } from '@/shared/format';
import { limitLabel } from '@/shared/memory';
import { memWarning, summarize, type Summary } from '../stats';
import type { SpineAnim } from '../types';

const props = defineProps<{ summary: Summary; anims: SpineAnim[] }>();

const limit = limitLabel();
const ratio = computed(() => {
  const { memBefore: before, memAfter: after } = props.summary;
  return after > 0 && before > after ? `${(before / after).toFixed(1).replace('.', ',')}× menos` : '';
});
/** Animaciones que aún pesan demasiado (las ya resueltas no cuentan) */
const overCount = computed(() => props.anims.filter((a) => { const w = memWarning(a); return w && w.state !== 'done'; }).length);
/** Ya se ha convertido algo: "ahora" baja respecto a como llegó */
const saved = computed(() => props.summary.memNow < props.summary.memBefore);
/** Todo lo que se puede convertir ya está convertido */
const allDone = computed(() => props.summary.toConvert === 0 && props.summary.converted > 0);
/** La más pesada ahora mismo (lo convertido cuenta como KTX2) */
const heaviest = computed(() => {
  let best: { name: string; bytes: number } | null = null;
  for (const a of props.anims) {
    const bytes = summarize([a]).memNow;
    if (!best || bytes > best.bytes) best = { name: a.name, bytes };
  }
  return best;
});
</script>

<template>
  <div class="mem-block" aria-live="polite">
    <div>
      <span class="label">Memoria en GPU · ahora</span>
      <span class="value" :class="{ good: allDone }">{{ fmtMB(summary.memNow) }} <small v-if="saved">· antes {{ fmtMB(summary.memBefore) }}<template v-if="allDone && ratio">, {{ ratio }}</template></small></span>
    </div>
    <div v-if="!allDone">
      <span class="label">{{ saved ? 'Si conviertes el resto' : 'Con KTX2' }}</span>
      <span class="value good">{{ fmtMB(summary.memAfter) }} <small v-if="ratio">· {{ ratio }}</small></span>
    </div>
    <div>
      <span class="label">Pasan de {{ limit }}</span>
      <span class="value" :class="overCount ? 'warn' : 'good'">{{ overCount || 'Ninguna' }}</span>
    </div>
    <div v-if="heaviest && anims.length > 1" class="heavy" :title="heaviest.name">
      Más pesada
      <span>{{ heaviest.name }} · {{ fmtMB(heaviest.bytes) }}</span>
    </div>
  </div>
</template>
