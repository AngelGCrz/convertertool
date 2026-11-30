<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, useTemplateRef, watch } from 'vue';
import DropZone from '@/shared/components/DropZone.vue';
import { errorMessage } from '@/shared/format';
import type { ViewerInput } from '@/shared/viewer/types';
import AnimCard from './components/AnimCard.vue';
import MemorySummary from './components/MemorySummary.vue';
import { buildViewerInput, previewBlocker } from './preview';
import type { MaxSize, SpineAnim } from './types';
import { useSpineKtx2 } from './useSpineKtx2';

// El visor (pixi.js + Spine) solo se carga al abrirlo
const AnimationViewer = defineAsyncComponent(() => import('@/shared/viewer/AnimationViewer.vue'));

const { anims, maxSize, loaded, busy, error, progress, result, downloadNote, summary, load, convert, convertAll, download, reset } =
  useSpineKtx2();

const MAX_OPTIONS: { value: MaxSize; label: string }[] = [
  { value: 2048, label: '2048 px (recomendado)' },
  { value: 1024, label: '1024 px' },
];

const toConvert = computed(() => summary.value.toConvert);
const convertLabel = computed(() =>
  toConvert.value ? `Convertir ${toConvert.value} ${toConvert.value === 1 ? 'imagen' : 'imágenes'}` : 'Nada que convertir',
);
// Una vez convertido, el tamaño máximo ya no se puede cambiar (el ZIP se hizo con ese tamaño)
const maxLocked = computed(() => busy.value || summary.value.converted > 0);
const pct = computed(() => (progress.total ? Math.round((progress.done / progress.total) * 100) : 100));

// Visor
const viewerInput = ref<ViewerInput | null>(null);
let viewerOpener: HTMLElement | null = null;
const playBlocked = (a: SpineAnim) => (busy.value ? 'Espera a que termine la conversión' : previewBlocker(a));
const canCompare = (a: SpineAnim) => a.pages.some((p) => p.status === 'converted');

async function openViewer(anim: SpineAnim) {
  viewerOpener = document.activeElement as HTMLElement | null;
  error.value = '';
  try {
    viewerInput.value = await buildViewerInput(anim);
  } catch (err) {
    error.value = errorMessage(err);
  }
}
function closeViewer() {
  viewerInput.value = null;
  viewerOpener?.focus();
}

const downloadBtn = useTemplateRef<HTMLButtonElement>('downloadBtn');
watch(result, async (r) => {
  if (!r) return;
  await nextTick();
  downloadBtn.value?.focus();
});
</script>

<template>
  <div class="tool">
    <header class="tool-header">
      <div class="kicker">Herramienta de texturas · Spine → KTX2</div>
      <h1>Conversor Spine KTX2</h1>
      <p class="lead">
        Convierte las imágenes de una animación de Spine a KTX2 para que ocupen hasta 16 veces menos memoria en el móvil.
      </p>
    </header>

    <template v-if="!loaded">
      <DropZone title="Arrastra aquí la carpeta exportada de Spine" accept=".atlas,.json,.skel,.webp,.png,.txt" @files="load">
        Puede ser una carpeta con una animación o una con varias dentro. Tiene que tener el archivo <b>.atlas</b> y sus
        imágenes <b>.webp</b> o <b>.png</b>.
      </DropZone>

      <section class="how panel" aria-label="Cómo funciona">
        <div><span class="n">Paso 1</span><b>Carga la carpeta</b><span>La que sale de Spine al exportar, con el .atlas, el .json y las imágenes.</span></div>
        <div><span class="n">Paso 2</span><b>Pulsa Convertir</b><span>Las imágenes de más de 2048 px se reducen y se pasan a KTX2.</span></div>
        <div><span class="n">Paso 3</span><b>Descarga el ZIP</b><span>Envíalo al equipo de desarrollo. Ya trae el .atlas actualizado.</span></div>
      </section>
    </template>

    <div v-if="error" class="notice bad" role="alert">{{ error }}</div>

    <section v-if="loaded" class="review" aria-label="Revisión">
      <MemorySummary :summary="summary" />

      <div class="toolbar">
        <div class="option" role="radiogroup" aria-labelledby="max-label">
          <span id="max-label">Tamaño máximo</span>
          <div class="seg">
            <label v-for="o in MAX_OPTIONS" :key="o.value">
              <input v-model="maxSize" type="radio" name="max" :value="o.value" :disabled="maxLocked"><span>{{ o.label }}</span>
            </label>
          </div>
        </div>
        <div class="option">
          <button class="linklike" type="button" :disabled="busy" @click="reset">Cargar otra carpeta</button>
          <button class="btn primary big" type="button" :disabled="busy || toConvert === 0" @click="convertAll">{{ convertLabel }}</button>
        </div>
      </div>

      <div v-if="progress.visible" class="progress panel">
        <div class="status">
          <span id="progress-text">{{ progress.text }}</span>
          <span>{{ progress.done }} de {{ progress.total }}</span>
        </div>
        <div class="bar" role="progressbar" aria-labelledby="progress-text" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="pct">
          <i :style="{ width: `${pct}%` }" />
        </div>
      </div>

      <div v-if="result" class="done panel">
        <h2>{{ result.title }}</h2>
        <p>{{ result.text }}</p>
        <div class="row">
          <button ref="downloadBtn" class="btn primary big" type="button" @click="download">Descargar ZIP</button>
          <button class="linklike" type="button" @click="reset">Convertir otra carpeta</button>
        </div>
        <p v-if="downloadNote" class="hint">{{ downloadNote }}</p>
      </div>

      <div class="anims">
        <AnimCard
          v-for="a in anims"
          :key="a.atlasPath"
          :anim="a"
          :play-blocked="playBlocked(a)"
          :can-compare="canCompare(a)"
          :busy="busy"
          @play="openViewer(a)"
          @convert="convert(a)"
        />
      </div>
    </section>

    <AnimationViewer v-if="viewerInput" :input="viewerInput" @close="closeViewer" />

    <footer>
      Codifica con Basis Universal (UASTC + Zstd, alfa premultiplicado), el mismo formato que usa el juego. Los archivos
      .json de Spine se copian sin cambios.
    </footer>
  </div>
</template>

<style scoped>
.tool { display: flex; flex-direction: column; gap: 24px; }
.review { display: flex; flex-direction: column; gap: 16px; }

.how { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.how div { padding: 14px 16px; }
.how b { display: block; font-family: var(--font-display); font-size: 15px; margin-bottom: 2px; }
.how span { color: var(--muted); font-size: 14px; }
.how .n { font-family: var(--font-mono); color: var(--accent); font-size: 12px; }

.toolbar { display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center; justify-content: space-between; }
.option { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.option > span { font-weight: 600; }
.seg { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: var(--surface); }
.seg label { position: relative; }
.seg input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
.seg input:disabled { cursor: not-allowed; }
.seg span { display: block; padding: 8px 14px; font-size: 14px; font-variant-numeric: tabular-nums; }
.seg label + label span { border-left: 1px solid var(--line); }
.seg input:checked + span { background: var(--accent); color: var(--accent-fg); font-weight: 600; }
.seg input:focus-visible + span { outline: 3px solid var(--accent); outline-offset: -3px; }

.anims { display: flex; flex-direction: column; gap: 14px; }

.progress { padding: 18px; display: flex; flex-direction: column; gap: 10px; }
.bar { height: 10px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
.bar > i { display: block; height: 100%; width: 0; background: var(--accent); transition: width .3s; }
.status { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; flex-wrap: wrap; }
.status span:last-child { color: var(--muted); font-variant-numeric: tabular-nums; }

.done { padding: 20px; display: flex; flex-direction: column; gap: 14px; border-color: var(--ok); }
.done h2 { margin: 0; font-family: var(--font-display); font-size: 21px; }
.done p { margin: 0; color: var(--muted); }
.done .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }

footer { font-size: 12px; color: var(--muted); }

@media (max-width: 640px) {
  .how { grid-template-columns: minmax(0, 1fr); }
}
</style>
