<script setup lang="ts">
import { computed } from 'vue';
import { fmtMB } from '@/shared/format';
import { MEM_LIMIT, type MemWarning } from '../stats';

const props = withDefaults(
  defineProps<{
    warning: MemWarning;
    /** Imágenes listas para convertir en esta animación (0 = sin botón Convertir ahora) */
    pending?: number;
    /** Se está convirtiendo algo */
    busy?: boolean;
    /** Si no se puede convertir todavía (faltan opciones de Texture), el motivo */
    convertBlocked?: string | null;
  }>(),
  { pending: 0, busy: false, convertBlocked: null },
);
const emit = defineEmits<{ convert: [] }>();

const limit = fmtMB(MEM_LIMIT).replace(',0', '');
const cls = computed(() => ({ convert: 'warn', still: 'bad', done: 'ok' })[props.warning.state]);

/** Una línea: cuánto pesa frente al máximo y qué pasa al convertir */
const text = computed(() => {
  const w = props.warning;
  switch (w.state) {
    case 'convert':
      return `Pesa ${fmtMB(w.before)} (máx. ${limit}). Con KTX2 bajará a ${fmtMB(w.after)}.`;
    case 'still':
      return `Pesa ${fmtMB(w.before)} (máx. ${limit}). Aun con KTX2 quedaría en ${fmtMB(w.after)}.`;
    case 'done':
      return `Listo: ahora pesa ${fmtMB(w.after)} (máx. ${limit}).`;
  }
});

/** Por qué no baja del límite y qué hacer (solo cuando convertir no basta) */
const reasons = computed(() => {
  const w = props.warning;
  if (w.state !== 'still') return [];
  const out: string[] = [];
  if (w.stuck.length) {
    out.push(`No se pueden convertir (ancho o alto no múltiplo de 4): ${w.stuck.map((p) => `${p.name} ${p.w}×${p.h}`).join(', ')}. Reexporta desde Spine con medidas múltiplo de 4.`);
  }
  if (w.broken.length) out.push(`Falta o da error: ${w.broken.join(', ')}.`);
  if (w.canShrink) out.push('Baja el Max size en Texture.');
  return out;
});
</script>

<template>
  <div class="mem-warning" :class="cls" role="status">
    <span class="text">{{ text }}</span>
    <details v-if="reasons.length">
      <summary>¿Por qué?</summary>
      <ul>
        <li v-for="r in reasons" :key="r">{{ r }}</li>
      </ul>
    </details>
    <button
      v-if="pending && warning.state === 'convert'"
      class="btn small"
      type="button"
      :disabled="busy || !!convertBlocked"
      :title="convertBlocked ?? undefined"
      @click="emit('convert')"
    >
      Convertir ahora
    </button>
  </div>
</template>

<style scoped>
.mem-warning { padding: 8px 16px; display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px; font-size: 13px; border-radius: var(--radius); }
.mem-warning.warn { background: var(--warn-soft); color: var(--warn); }
.mem-warning.bad { background: var(--bad-soft); color: var(--bad); }
.mem-warning.ok { background: var(--ok-soft); color: var(--ok); }
.text { flex: 1 1 auto; font-weight: 600; }
details { order: 3; flex-basis: 100%; }
summary { cursor: pointer; width: max-content; text-decoration: underline; text-underline-offset: 3px; }
ul { margin: 4px 0 2px; padding-left: 18px; overflow-wrap: anywhere; }
.small { padding: 4px 10px; font-size: 13px; }
</style>
