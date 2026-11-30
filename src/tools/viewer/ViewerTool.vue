<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue';
import DropZone from '@/shared/components/DropZone.vue';
import type { FileEntry } from '@/shared/files';
import { errorMessage } from '@/shared/format';
import type { ViewerInput } from '@/shared/viewer/types';
import { useViewerTool, type ItemKind, type ViewItem } from './useViewerTool';

const AnimationViewer = defineAsyncComponent(() => import('@/shared/viewer/AnimationViewer.vue'));

const { items, loading, error, load, reset } = useViewerTool();
const openError = ref('');
const viewerInput = ref<ViewerInput | null>(null);
let opener: HTMLElement | null = null;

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

async function open(item: ViewItem) {
  opener = document.activeElement as HTMLElement | null;
  openError.value = '';
  try {
    viewerInput.value = await item.open();
  } catch (err) {
    openError.value = errorMessage(err);
  }
}
function close() {
  viewerInput.value = null;
  opener?.focus();
}

async function onFiles(entries: FileEntry[]) {
  const loaded = await load(entries);
  // Si solo hay una animación, se abre directamente (una imagen suelta no: puede ser un spritesheet sin su .json)
  const [only] = loaded;
  if (loaded.length === 1 && only && !only.problem && only.kind !== 'image') await open(only);
}
function again() {
  reset();
  openError.value = '';
}
</script>

<template>
  <div class="tool">
    <header class="tool-header">
      <div class="kicker">Herramienta de animación · Visualizador</div>
      <h1>Visualizador</h1>
      <p class="lead">
        Reproduce animaciones de Spine, secuencias de fotogramas e imágenes en PNG, WebP o KTX2, tal como se ven en el
        juego.
      </p>
    </header>

    <template v-if="!items.length">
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

      <section class="how panel" aria-label="Qué se puede ver">
        <div><span class="n">Spine</span><b>Animaciones</b><span>Con sus animaciones y skins. Versiones 4.2 y 4.3, con imágenes PNG, WebP o KTX2.</span></div>
        <div><span class="n">Fotogramas</span><b>Spritesheets y secuencias</b><span>Un .json con su imagen (TexturePacker, también en varias partes) o imágenes numeradas. Se reproducen con los FPS que elijas.</span></div>
        <div><span class="n">Imágenes</span><b>Sueltas</b><span>Para ver cómo queda una textura, por ejemplo un KTX2, con zoom y distintos fondos.</span></div>
      </section>
    </template>

    <div v-if="error" class="notice bad" role="alert">{{ error }}</div>
    <div v-if="openError" class="notice bad" role="alert">{{ openError }}</div>

    <section v-if="items.length" class="results" aria-label="Contenido cargado">
      <div class="bar">
        <span class="hint">{{ counts }}</span>
        <button class="linklike" type="button" @click="again">Cargar otros archivos</button>
      </div>
      <p v-if="sheetTip" class="notice warn">
        Si alguna imagen tiene varios fotogramas dentro (un spritesheet), carga también su <b>.json</b> para verla animada.
      </p>
      <ul class="list panel">
        <li v-for="item in items" :key="item.id" class="item">
          <span class="chip" :class="KIND_CLASS[item.kind]">{{ item.badge }}</span>
          <div class="info">
            <b>{{ item.name }}</b>
            <span class="path">{{ item.path }}</span>
            <span class="detail">{{ item.detail }}</span>
            <span v-if="item.problem" class="problem">{{ item.problem }}</span>
          </div>
          <button class="btn play" type="button" :disabled="!!item.problem" :title="item.problem ?? ''" @click="open(item)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            Ver
          </button>
        </li>
      </ul>
    </section>

    <AnimationViewer v-if="viewerInput" :input="viewerInput" @close="close" />
  </div>
</template>

<style scoped>
.tool { display: flex; flex-direction: column; gap: 24px; }
.how { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.how div { padding: 14px 16px; }
.how b { display: block; font-family: var(--font-display); font-size: 15px; margin-bottom: 2px; }
.how span { color: var(--muted); font-size: 14px; }
.how .n { font-family: var(--font-mono); color: var(--accent); font-size: 12px; }

.results { display: flex; flex-direction: column; gap: 12px; }
.bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.list { list-style: none; margin: 0; padding: 0; }
.item { display: grid; grid-template-columns: 110px minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 12px 16px; }
.item + .item { border-top: 1px solid var(--line); }
.item .chip { justify-self: start; }
.info { display: flex; flex-direction: column; min-width: 0; }
.info b { font-family: var(--font-display); font-size: 16px; word-break: break-all; }
.path { font-family: var(--font-mono); font-size: 12px; color: var(--muted); word-break: break-all; }
.detail { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.problem { font-size: 12px; color: var(--bad); }
.play { padding: 7px 12px; font-size: 14px; }
.play svg { width: 16px; height: 16px; fill: currentColor; }

@media (max-width: 640px) {
  .how { grid-template-columns: minmax(0, 1fr); }
  .item { grid-template-columns: minmax(0, 1fr) auto; }
  .item .chip { grid-column: 1; }
  .info { grid-column: 1; }
  .play { grid-column: 2; grid-row: 1 / span 2; }
}
</style>
