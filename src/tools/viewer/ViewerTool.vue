<script setup lang="ts">
import { computed, defineAsyncComponent, ref, shallowRef, watch } from 'vue';
import DropZone from '@/shared/components/DropZone.vue';
import Workspace from '@/shared/components/Workspace.vue';
import type { FileEntry } from '@/shared/files';
import { errorMessage, fmtMB } from '@/shared/format';
import { limitLabel, type MemLevel } from '@/shared/memory';
import type { ViewerInput } from '@/shared/viewer/types';
import { useViewerTool, type ItemKind, type ViewItem } from './useViewerTool';

const AnimationViewer = defineAsyncComponent(() => import('@/shared/viewer/AnimationViewer.vue'));

// En la web los archivos llegan por la zona de arrastre. Dentro de otra aplicación (la extensión de VS Code)
// llegan por `files`: sin zona de arrastre, y "Otros archivos" se pide fuera con `again`.
const props = withDefaults(
  defineProps<{
    embedded?: boolean;
    /** Lo que mostrar; `focus` es la ruta de lo que se abre directamente (p. ej. un .atlas) */
    files?: { entries: FileEntry[]; focus?: string } | null;
    /** Texto bajo "Visualizador" (p. ej. la carpeta abierta); si no, la descripción de la herramienta */
    subtitle?: string;
  }>(),
  { embedded: false, files: null, subtitle: '' },
);
const emit = defineEmits<{ again: [] }>();
defineSlots<{ actions?(): unknown }>();

const { items, loading, error, load, reset } = useViewerTool();
const openError = ref('');

const KIND_CLASS: Record<ItemKind, string> = { spine: 'ready', sheet: 'warn', sequence: 'ok', image: 'work' };
// Si hay imágenes sueltas, puede que alguna sea un spritesheet cargado sin su .json
const sheetTip = computed(() => items.value.some((i) => i.kind === 'image'));
const counts = computed(() => {
  const c = { spine: 0, sheet: 0, sequence: 0, image: 0 };
  for (const i of items.value) c[i.kind]++;
  const bits: string[] = [];
  if (c.spine) bits.push(`${c.spine} ${c.spine === 1 ? 'animación de Spine' : 'animaciones de Spine'}`);
  if (c.sheet) bits.push(`${c.sheet} ${c.sheet === 1 ? 'spritesheet' : 'spritesheets'}`);
  if (c.sequence) bits.push(`${c.sequence} ${c.sequence === 1 ? 'secuencia' : 'secuencias'}`);
  if (c.image) bits.push(`${c.image} ${c.image === 1 ? 'imagen' : 'imágenes'}`);
  return bits.join(' · ');
});

// ---------------------------------------------------------------------------
// Memoria en GPU
// ---------------------------------------------------------------------------
const LIMIT = limitLabel();
const byMemory = ref(false);
const shown = computed(() => (byMemory.value ? [...items.value].sort((a, b) => b.mem.bytes - a.mem.bytes) : items.value));

const memTotal = computed(() => {
  let bytes = 0;
  let asKtx2 = 0;
  for (const i of items.value) {
    bytes += i.mem.bytes;
    asKtx2 += i.mem.asKtx2;
  }
  const over = items.value.filter((i) => i.mem.level !== 'ok').length;
  const heaviest = items.value.reduce<ViewItem | null>((m, i) => (!m || i.mem.bytes > m.mem.bytes ? i : m), null);
  return { bytes, asKtx2, over, heaviest };
});
const ratio = (a: number, b: number) => `${(a / b).toFixed(1).replace('.', ',')}× menos`;

/** Debajo del peso: "KTX2" si ya lo es todo, o lo que pesaría en KTX2 si bajara */
function memSub(item: ViewItem): string {
  const t = item.mem.textures;
  if (t.length && t.every((x) => x.ktx2)) return 'KTX2';
  return item.mem.asKtx2 < item.mem.bytes ? `en KTX2: ${fmtMB(item.mem.asKtx2)}` : '';
}
const levelClass = (l: MemLevel) => l;

// ---------------------------------------------------------------------------
// Elemento elegido: se reproduce en el centro
// ---------------------------------------------------------------------------
const selectedId = ref<string | null>(null);
const selected = computed(() => items.value.find((i) => i.id === selectedId.value) ?? null);
const viewerInput = shallowRef<ViewerInput | null>(null);

watch(selected, async (item) => {
  viewerInput.value = null;
  openError.value = '';
  if (!item || item.problem) return;
  try {
    const input = await item.open();
    if (selected.value === item) viewerInput.value = input;
  } catch (err) {
    openError.value = errorMessage(err);
  }
});

async function onFiles(entries: FileEntry[], focus?: string) {
  const reopen = selectedId.value;
  const loaded = await load(entries);
  const usable = (i: ViewItem | undefined) => (i && !i.problem ? i : undefined);
  // Lo que estaba elegido (al recargar) o lo pedido; si no, el primero que se pueda ver
  // (una imagen suelta no: puede ser un spritesheet sin su .json)
  const first =
    usable(loaded.find((i) => i.id === reopen)) ??
    usable(focus ? loaded.find((i) => i.path.toLowerCase() === focus.toLowerCase()) : undefined) ??
    loaded.find((i) => !i.problem && i.kind !== 'image') ??
    loaded.find((i) => !i.problem) ??
    loaded[0];
  selectedId.value = first?.id ?? null;
}
function again() {
  if (props.embedded) {
    emit('again');
    return;
  }
  reset();
  selectedId.value = null;
  openError.value = '';
}

watch(
  () => props.files,
  (f) => {
    if (f) void onFiles(f.entries, f.focus);
  },
  { immediate: true },
);
</script>

<template>
  <Workspace>
    <template #toolbar>
      <div class="brand">
        <b>Visualizador</b>
        <span :title="subtitle || undefined">{{ subtitle || 'Spine, secuencias e imágenes, tal como se ven en el juego' }}</span>
      </div>
      <button v-if="items.length" class="tool-btn" type="button" @click="again">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
        Otros archivos
      </button>
      <slot name="actions" />
      <div class="spacer" />
      <div v-if="items.length" class="mem-block" aria-live="polite">
        <div>
          <span class="label">Memoria en GPU · todo lo cargado</span>
          <span class="value">{{ fmtMB(memTotal.bytes) }}</span>
        </div>
        <div>
          <span class="label">Si todo fuera KTX2</span>
          <span v-if="memTotal.asKtx2 < memTotal.bytes" class="value good">{{ fmtMB(memTotal.asKtx2) }} <small>· {{ ratio(memTotal.bytes, memTotal.asKtx2) }}</small></span>
          <span v-else class="value" title="Ya está en KTX2 o no se puede convertir">{{ fmtMB(memTotal.asKtx2) }} <small>· ya en KTX2</small></span>
        </div>
        <div>
          <span class="label">Pasan de {{ LIMIT }}</span>
          <span class="value" :class="memTotal.over ? 'bad' : 'good'">{{ memTotal.over || 'Ninguna' }}</span>
        </div>
        <div v-if="memTotal.heaviest && items.length > 1" class="heavy" :title="memTotal.heaviest.name">
          Más pesada
          <span>{{ memTotal.heaviest.name }} · {{ fmtMB(memTotal.heaviest.mem.bytes) }}</span>
        </div>
      </div>
    </template>

    <template v-if="error || openError || (items.length && sheetTip)" #banner>
      <p v-if="error" class="notice bad" role="alert">{{ error }}</p>
      <p v-if="openError" class="notice bad" role="alert">{{ openError }}</p>
      <p v-if="items.length && sheetTip" class="notice warn">
        Si alguna imagen tiene varios fotogramas dentro (un spritesheet), carga también su <b>.json</b> para verla animada.
      </p>
    </template>

    <template v-if="items.length" #list>
      <div class="ws-head">
        <span>Cargado · {{ items.length }}</span>
        <label class="ws-check"><input v-model="byMemory" type="checkbox"> Por memoria</label>
      </div>
      <ul class="items">
        <li v-for="item in shown" :key="item.id">
          <button
            class="row"
            :class="{ selected: selected === item }"
            type="button"
            :aria-current="selected === item ? 'true' : undefined"
            @click="selectedId = item.id"
          >
            <span class="chip kind" :class="KIND_CLASS[item.kind]">{{ item.badge }}</span>
            <span class="info">
              <b>{{ item.name }}</b>
              <span>{{ item.detail }}<template v-if="memSub(item)"> · {{ memSub(item) }}</template></span>
              <span v-if="item.problem" class="problem">{{ item.problem }}</span>
            </span>
            <span class="chip mem" :class="levelClass(item.mem.level)" :title="`Memoria en GPU. Máximo recomendado por animación: ${LIMIT}`">{{ fmtMB(item.mem.bytes) }}</span>
          </button>
        </li>
      </ul>
    </template>

    <p v-if="!items.length && embedded" class="loading" role="status">{{ loading ? 'Leyendo archivos…' : 'No hay nada que se pueda ver.' }}</p>
    <div v-else-if="!items.length" class="empty">
      <DropZone
        :title="loading ? 'Leyendo archivos…' : 'Arrastra aquí la animación o las imágenes'"
        :disabled="loading"
        accept=".atlas,.json,.skel,.png,.webp,.ktx2,.txt"
        @files="onFiles"
      >
        Una carpeta exportada de Spine (<b>.atlas</b> + <b>.json</b>/<b>.skel</b> + imágenes), un spritesheet
        (<b>.json</b> + su imagen), una secuencia de fotogramas numerados (<b>explosion_001.png</b>,
        <b>explosion_002.png</b>…) o imágenes sueltas. Formatos: <b>PNG</b>, <b>WebP</b> y <b>KTX2</b>.
      </DropZone>
      <ul class="how" aria-label="Qué se puede ver">
        <li><span class="n">Spine</span><b>Animaciones</b><span>Con sus animaciones y skins. Versiones 4.2 y 4.3, con imágenes PNG, WebP o KTX2.</span></li>
        <li><span class="n">Fotogramas</span><b>Spritesheets y secuencias</b><span>Un .json con su imagen (TexturePacker, también en varias partes) o imágenes numeradas. Se reproducen con los FPS que elijas.</span></li>
        <li><span class="n">Imágenes</span><b>Sueltas</b><span>Para ver cómo queda una textura, por ejemplo un KTX2, con zoom y distintos fondos.</span></li>
      </ul>
    </div>
    <template v-else-if="selected">
      <p v-if="selected.problem" class="loading problem">{{ selected.problem }}</p>
      <AnimationViewer v-else-if="viewerInput" :key="selected.id" :input="viewerInput" embedded />
      <p v-else-if="!openError" class="loading">Cargando…</p>
    </template>
    <p v-else class="loading">Elige algo de la lista.</p>

    <template v-if="selected" #inspector>
      <div class="ws-head">{{ selected.badge }}</div>
      <dl class="facts">
        <dt>Nombre</dt><dd>{{ selected.name }}</dd>
        <dt>Ruta</dt><dd class="mono">{{ selected.path }}</dd>
        <dt>Contenido</dt><dd>{{ selected.detail }}</dd>
        <dt>Memoria</dt>
        <dd><b :class="levelClass(selected.mem.level)">{{ fmtMB(selected.mem.bytes) }}</b> en GPU<template v-if="memSub(selected)"> · {{ memSub(selected) }}</template></dd>
        <dt>Límite</dt><dd>{{ LIMIT }} por animación</dd>
      </dl>
      <div v-if="selected.mem.status" class="mem-note" :class="levelClass(selected.mem.level)" role="status">
        <span>{{ selected.mem.status }}</span>
        <ul v-if="selected.mem.tips.length">
          <li v-for="t in selected.mem.tips" :key="t">{{ t }}</li>
        </ul>
      </div>
      <template v-if="selected.mem.textures.length">
        <div class="ws-head">Texturas · {{ selected.mem.textures.length }}</div>
        <div class="tex-wrap">
          <table class="tex">
            <tbody>
              <tr v-for="(t, k) in selected.mem.textures" :key="k">
                <td class="tname" :title="t.name">{{ t.name }}</td>
                <td>{{ t.w }}×{{ t.h }}</td>
                <td>{{ t.name.slice(t.name.lastIndexOf('.') + 1).toUpperCase() }}</td>
                <td class="num">{{ fmtMB(t.bytes) }}</td>
                <td v-if="t.convertible" class="muted">en KTX2: {{ fmtMB(t.asKtx2) }}</td>
                <td v-else-if="!t.ktx2" class="muted" title="Para pasarla a KTX2, el ancho y el alto tienen que ser múltiplos de 4">no se puede pasar a KTX2 (medidas)</td>
                <td v-else />
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>

    <template #status>
      <template v-if="items.length">
        <span>{{ counts }}</span>
        <span>PNG y WebP: 4 bytes por píxel · KTX2: 1 byte por píxel (BC7, ASTC o ETC2). Máximo por animación: {{ LIMIT }}.</span>
      </template>
      <span v-else>Nada cargado</span>
    </template>
  </Workspace>
</template>

<style scoped>
.brand { display: flex; flex-direction: column; line-height: 1.25; padding-right: 12px; margin-right: 4px; border-right: 1px solid var(--line); min-width: 0; }
.brand b { font-family: var(--font-display); font-size: 15px; }
.brand span { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.spacer { flex: 1; }
.notice { margin: 0; border-radius: 0; border-bottom: 1px solid var(--line); font-size: 13px; padding: 8px 16px; }

.items { list-style: none; margin: 0; padding: 4px 0; }
.row {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: center; width: 100%; text-align: left;
  padding: 10px 12px 10px 9px; border: 0; border-left: 3px solid transparent; background: transparent; color: var(--fg); font: inherit; cursor: pointer;
}
.row:hover { background: var(--surface-2); }
.row.selected { border-left-color: var(--accent); background: var(--accent-soft); }
.row:focus-visible { outline: 3px solid var(--accent); outline-offset: -3px; }
.kind { font-size: 10px; padding: 2px 7px; }
.info { display: flex; flex-direction: column; min-width: 0; font-size: 11px; color: var(--muted); }
.info b { font-family: var(--font-mono); font-weight: 500; font-size: 13px; color: var(--fg); overflow-wrap: anywhere; }
.problem { color: var(--bad); }
.mem { font-size: 11px; padding: 2px 8px; font-variant-numeric: tabular-nums; }
.chip.ok { background: var(--ok-soft); color: var(--ok); }

.empty { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 16px; padding: 32px; max-width: 760px; width: 100%; margin: 0 auto; }
.how { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.how li { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border-radius: var(--radius); background: var(--surface); border: 1px solid var(--line); }
.how b { font-family: var(--font-display); font-size: 14px; }
.how span { color: var(--muted); font-size: 13px; }
.how .n { font-family: var(--font-mono); color: var(--accent); font-size: 12px; }
.loading { margin: 0; padding: 24px; color: var(--muted); }
.loading.problem { color: var(--bad); }

.facts { margin: 0; padding: 12px 14px; display: grid; grid-template-columns: 88px minmax(0, 1fr); gap: 6px 10px; font-size: 13px; }
.facts dt { color: var(--muted); }
.facts dd { margin: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.facts .mono { font-family: var(--font-mono); font-size: 12px; }
.facts b.ok { color: var(--ok); }
.facts b.warn { color: var(--warn); }
.facts b.bad { color: var(--bad); }
.mem-note { margin: 0 14px 12px; padding: 8px 10px; border-radius: 8px; font-size: 13px; }
.mem-note.warn { background: var(--warn-soft); color: var(--warn); }
.mem-note.bad { background: var(--bad-soft); color: var(--bad); }
.mem-note ul { margin: 4px 0 0; padding-left: 18px; }
.tex-wrap { overflow-x: auto; padding: 8px 14px 14px; }
.tex { border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
.tex td { padding: 4px 10px 4px 0; white-space: nowrap; }
.tex .tname { font-family: var(--font-mono); max-width: 140px; overflow: hidden; text-overflow: ellipsis; }
.tex .num { text-align: right; }
.tex .muted { color: var(--muted); }

@media (max-width: 760px) {
  .brand { border-right: 0; flex: 1 1 100%; }
  .spacer { display: none; }
  .how { grid-template-columns: minmax(0, 1fr); }
  .empty { padding: 16px; }
}
</style>
