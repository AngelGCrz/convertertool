<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue';
import DropZone from '@/shared/components/DropZone.vue';
import Workspace from '@/shared/components/Workspace.vue';
import { errorMessage, fmtMB } from '@/shared/format';
import { basename } from '@/shared/paths';
import { BLEND_LABEL } from '@/shared/spine/blend';
import { blendAdvice } from './blendAdvice';
import type { ViewerInput } from '@/shared/viewer/types';
import AnimDetail from './components/AnimDetail.vue';
import AnimRow from './components/AnimRow.vue';
import MemorySummary from './components/MemorySummary.vue';
import TexturePanel from './components/TexturePanel.vue';
import { buildViewerInput, previewBlocker } from './preview';
import { MEM_LIMIT, memWarning, overLimit, sortByMemory, summarize } from './stats';
import type { SpineAnim } from './types';
import { settingsLabel, type TextureSettings } from './settings';
import { useSpineKtx2 } from './useSpineKtx2';

// El visor (pixi.js + Spine) solo se carga al abrirlo
const AnimationViewer = defineAsyncComponent(() => import('@/shared/viewer/AnimationViewer.vue'));

const {
  anims, rootName, settings, missing, usedSettings, isStale, toConvertAll, convertedAlpha, loaded, busy, error, progress, result, downloadNote, summary,
  load, convert, convertAll, download, reset,
} = useSpineKtx2();

const toConvert = toConvertAll;
const convertLabel = computed(() =>
  toConvert.value ? `Convertir ${toConvert.value} ${toConvert.value === 1 ? 'imagen' : 'imágenes'}` : 'Nada que convertir',
);
// No se convierte nada hasta elegir todas las opciones de Texture
const convertBlocked = computed(() => (missing.value.length ? `Falta elegir: ${missing.value.join(', ')}` : null));
const pct = computed(() => (progress.total ? Math.round((progress.done / progress.total) * 100) : 100));

// ---------------------------------------------------------------------------
// Lista: las que superan el límite de memoria primero, filtro para ver solo esas y búsqueda por nombre
// ---------------------------------------------------------------------------
const onlyOver = ref(false);
const search = ref('');
const limitMB = MEM_LIMIT / (1024 * 1024);
const overCount = computed(() => anims.value.filter(overLimit).length);
const shownAnims = computed(() => {
  const list = anims.value.length > 1 ? sortByMemory(anims.value, onlyOver.value) : anims.value;
  const q = search.value.trim().toLowerCase();
  return q ? list.filter((a) => a.name.toLowerCase().includes(q)) : list;
});
watch(overCount, (n) => {
  if (!n) onlyOver.value = false;
});
const imageCount = computed(() => anims.value.reduce((n, a) => n + a.pages.length, 0));

const selectedPath = ref<string | null>(null);
const selected = computed<SpineAnim | null>(
  () => shownAnims.value.find((a) => a.atlasPath === selectedPath.value) ?? shownAnims.value[0] ?? null,
);
watch(loaded, (l) => {
  if (!l) selectedPath.value = null;
});

// Texture settings sigue a la animación elegida: si ya está convertida, muestra las opciones con que se convirtió;
// si no, las que se usarán para convertir (draft, lo último elegido para las no convertidas)
let draft: TextureSettings = { ...settings.value };
watch(
  () => (selected.value ? usedSettings(selected.value) : null),
  (used, before) => {
    // Mientras convierte, lo que se reconvierte pasa un momento por "sin convertir": no tocar el panel
    if (busy.value) return;
    if (used) settings.value = { ...used };
    else if (before) settings.value = { ...draft };
  },
);
watch(settings, (s) => {
  if (!selected.value || !usedSettings(selected.value)) draft = { ...s };
});
const panelNote = computed(() => {
  const a = selected.value;
  if (!a || !usedSettings(a)) return loaded.value ? 'Opciones para convertir' : '';
  return isStale(a) ? `Cambiadas: pulsa «Volver a convertir» para aplicarlas a ${a.name}` : `Con estas opciones se convirtió ${a.name}`;
});

const playBlocked = (a: SpineAnim) => (busy.value ? 'Espera a que termine la conversión' : previewBlocker(a));
const canCompare = (a: SpineAnim) => a.pages.some((p) => p.status === 'converted');

/** Transparency y Optimizar para Pixi que cuentan para la animación: los de su conversión, o los elegidos ahora */
const alphaFor = (a: SpineAnim) => usedSettings(a)?.alpha ?? settings.value.alpha;
const forGameFor = (a: SpineAnim) => usedSettings(a)?.forGame ?? settings.value.forGame;

/** El aviso más importante de cada animación, para la lista */
function flag(a: SpineAnim): string {
  const w = memWarning(a);
  if (w && w.state !== 'done') return `Pesa más de ${limitMB} MB`;
  return blendAdvice(a.info, alphaFor(a), forGameFor(a))?.short ?? previewBlocker(a) ?? '';
}

// ---------------------------------------------------------------------------
// Centro: páginas o reproductor (dentro de la ventana; compara original y KTX2 si ya hay conversión)
// ---------------------------------------------------------------------------
const view = ref<'pages' | 'anim'>('pages');
const viewerInput = shallowRef<ViewerInput | null>(null);
const viewerKey = ref(0);

async function refreshViewer() {
  const anim = selected.value;
  if (view.value !== 'anim' || !anim) {
    viewerInput.value = null;
    return;
  }
  if (playBlocked(anim)) {
    view.value = 'pages';
    return;
  }
  error.value = '';
  try {
    const input = await buildViewerInput(anim, convertedAlpha(anim));
    if (selected.value !== anim || view.value !== 'anim') return;
    viewerInput.value = input;
    viewerKey.value++;
  } catch (err) {
    error.value = errorMessage(err);
    view.value = 'pages';
  }
}
watch([selected, view, () => (selected.value ? canCompare(selected.value) : false), busy], refreshViewer);

function showAnimation() {
  if (selected.value && !playBlocked(selected.value)) view.value = 'anim';
}

// ---------------------------------------------------------------------------
// Detalles de la animación elegida (panel derecho)
// ---------------------------------------------------------------------------
const selectedMem = computed(() => {
  const a = selected.value;
  if (!a) return '';
  if (a.pages.every((p) => p.status === 'skip')) return 'Ya es KTX2: no hay nada que convertir';
  const s = summarize([a]);
  return s.converted ? `${fmtMB(s.memBefore)} → ${fmtMB(s.memAfter)}` : `${fmtMB(s.memBefore)} (con KTX2: ${fmtMB(s.memAfter)})`;
});
const selectedPages = computed(() => {
  const a = selected.value;
  if (!a) return '';
  const sizes = new Map<string, number>();
  for (const p of a.pages) if (p.w) sizes.set(`${p.w}×${p.h}`, (sizes.get(`${p.w}×${p.h}`) ?? 0) + 1);
  const list = [...sizes].map(([s, n]) => (n > 1 ? `${n} × ${s}` : s)).join(' · ');
  return `${a.pages.length}${list ? ` · ${list}` : ''}`;
});

const selectedBlends = computed(() => {
  const info = selected.value?.info;
  if (!info) return '';
  return (Object.keys(BLEND_LABEL) as (keyof typeof BLEND_LABEL)[])
    .filter((b) => info.blends[b].length)
    .map((b) => `${BLEND_LABEL[b]} ${info.blends[b].length}`)
    .join(' · ');
});

const statusDetail = computed(() => {
  const s = summary.value;
  const bits = [`${s.toConvert + s.converted} se convierten`];
  if (s.kept) bits.push(`${s.kept} se quedan igual`);
  if (s.problems) bits.push(`${s.problems} con problemas`);
  return bits.join(' · ');
});
const statusText = computed(() => {
  if (busy.value) return progress.text;
  if (result.value) return result.value.title;
  if (!toConvert.value) return 'Nada que convertir';
  return convertBlocked.value ? 'Faltan opciones de Texture' : 'Listo para convertir';
});

const downloadBtn = useTemplateRef<HTMLButtonElement>('downloadBtn');
watch(result, async (r) => {
  if (!r) return;
  await nextTick();
  downloadBtn.value?.focus();
});

function again() {
  view.value = 'pages';
  search.value = '';
  reset();
}
</script>

<template>
  <Workspace>
    <template #toolbar>
      <div class="brand">
        <b>Conversor Spine KTX2</b>
        <span :class="{ folder: loaded }">{{ loaded ? rootName : 'Hasta 16 veces menos memoria en el móvil' }}</span>
      </div>
      <template v-if="loaded">
        <button class="tool-btn" type="button" :disabled="busy" @click="again">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
          Otra carpeta
        </button>
        <button
          class="tool-btn"
          type="button"
          :disabled="!selected || !!playBlocked(selected)"
          :title="selected ? (playBlocked(selected) ?? undefined) : undefined"
          @click="showAnimation"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          {{ selected && canCompare(selected) ? 'Comparar' : 'Ver' }}
        </button>
      </template>
      <div class="spacer" />
      <MemorySummary v-if="loaded" :summary="summary" :anims="anims" />
      <button
        class="btn primary"
        type="button"
        :disabled="!loaded || busy || toConvert === 0 || !!convertBlocked"
        :title="convertBlocked ?? undefined"
        @click="convertAll"
      >
        {{ loaded ? convertLabel : 'Convertir' }}
      </button>
      <button ref="downloadBtn" class="btn" type="button" :disabled="!result" @click="download">Descargar ZIP</button>
    </template>

    <template v-if="progress.visible || result || error || (loaded && convertBlocked && toConvert)" #banner>
      <div v-if="progress.visible" class="progress">
        <div class="status">
          <span id="progress-text">{{ progress.text }}</span>
          <span>{{ progress.done }} de {{ progress.total }}</span>
        </div>
        <div class="bar" role="progressbar" aria-labelledby="progress-text" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="pct">
          <i :style="{ width: `${pct}%` }" />
        </div>
      </div>
      <div v-if="result" class="done" role="status">
        <div>
          <b>{{ result.title }}</b>
          <span>{{ result.text }}</span>
          <span v-if="downloadNote" class="hint">{{ downloadNote }}</span>
        </div>
        <button class="btn primary small" type="button" @click="download">Descargar ZIP</button>
        <button class="linklike" type="button" @click="again">Convertir otra carpeta</button>
      </div>
      <p v-if="error" class="notice bad" role="alert">{{ error }}</p>
      <p v-if="loaded && convertBlocked && toConvert" class="notice warn">{{ convertBlocked }}.</p>
    </template>

    <template v-if="loaded" #list>
      <div class="ws-head">
        <span>Animaciones · {{ anims.length }}</span>
        <label v-if="anims.length > 1 && overCount" class="ws-check" :title="`Solo las que superan ${limitMB} MB`">
          <input v-model="onlyOver" type="checkbox">
          &gt; {{ limitMB }} MB ({{ overCount }} de {{ anims.length }})
        </label>
      </div>
      <div v-if="anims.length > 1" class="search">
        <input v-model="search" type="search" placeholder="Buscar" aria-label="Buscar animación">
      </div>
      <p v-if="anims.length > 1 && overCount" class="list-hint">Primero las que superan {{ limitMB }} MB, de mayor a menor.</p>
      <ul class="anims">
        <li v-for="a in shownAnims" :key="a.atlasPath">
          <AnimRow :anim="a" :selected="selected === a" :flag="flag(a)" @select="selectedPath = a.atlasPath" />
        </li>
      </ul>
      <p v-if="!shownAnims.length" class="list-hint">Ninguna coincide.</p>
    </template>

    <template v-if="!loaded">
      <div class="empty">
        <DropZone title="Arrastra aquí la carpeta exportada de Spine" accept=".atlas,.json,.skel,.webp,.png,.txt" @files="load">
          Puede ser una carpeta con una animación o una con varias dentro. Tiene que tener el archivo <b>.atlas</b> y sus
          imágenes <b>.webp</b> o <b>.png</b>.
        </DropZone>
        <ol class="how" aria-label="Cómo funciona">
          <li><span class="n">1</span><b>Carga la carpeta</b><span>La que sale de Spine al exportar, con el .atlas, el .json y las imágenes.</span></li>
          <li><span class="n">2</span><b>Elige opciones y convierte</b><span>Las opciones de Texture, a la derecha. Las imágenes más grandes que Max size se reducen a la mitad hasta caber.</span></li>
          <li><span class="n">3</span><b>Descarga el ZIP</b><span>Envíalo al equipo de desarrollo. Ya trae el .atlas actualizado.</span></li>
        </ol>
      </div>
    </template>
    <AnimDetail
      v-else-if="selected"
      v-model:view="view"
      :anim="selected"
      :play-blocked="playBlocked(selected)"
      :can-compare="canCompare(selected)"
      :busy="busy"
      :convert-blocked="convertBlocked"
      :show-convert="anims.length > 1"
      :alpha="alphaFor(selected)"
      :for-game="forGameFor(selected)"
      :stale="isStale(selected)"
      @convert="convert(selected)"
    >
      <AnimationViewer v-if="viewerInput" :key="viewerKey" :input="viewerInput" embedded :show-title="false" />
      <p v-else class="loading">Cargando…</p>
    </AnimDetail>
    <p v-else class="loading">Elige una animación de la lista.</p>

    <template #inspector>
      <TexturePanel v-model="settings" :disabled="busy" :note="panelNote" :note-warn="!!selected && isStale(selected)" />
      <template v-if="selected">
        <div class="ws-head">Animación: {{ selected.name }}</div>
        <dl class="facts">
          <dt>Memoria</dt><dd>{{ selectedMem }}</dd>
          <template v-if="usedSettings(selected)">
            <dt>Convertida con</dt><dd>{{ settingsLabel(usedSettings(selected)!) }}<template v-if="isStale(selected)"><br><span class="stale">Las de Texture settings han cambiado</span></template></dd>
          </template>
          <dt>Límite</dt><dd>{{ limitMB }} MB por animación</dd>
          <dt>Páginas</dt><dd>{{ selectedPages }}</dd>
          <template v-if="selected.info">
            <dt>Mezcla</dt><dd>{{ selectedBlends }}</dd>
            <template v-if="selected.info.layers.length"><dt>Capas</dt><dd>{{ selected.info.layers.join(', ') }}</dd></template>
          </template>
          <dt>Archivos</dt>
          <dd class="mono">{{ [basename(selected.atlasPath), ...selected.extras.map((e) => basename(e.path))].join(', ') }}<template v-if="!selected.extras.length"> · sin .json en la carpeta</template></dd>
        </dl>
      </template>
      <p class="about">
        Codifica con Basis Universal según las opciones de Texture. El .atlas se actualiza con los nombres .ktx2 y su "pma".
        Los archivos .json de Spine se copian sin cambios.
      </p>
    </template>

    <template #status>
      <template v-if="loaded">
        <span>{{ anims.length }} {{ anims.length === 1 ? 'animación' : 'animaciones' }} · {{ imageCount }} {{ imageCount === 1 ? 'imagen' : 'imágenes' }}: {{ statusDetail }}</span>
        <span>PNG y WebP: 4 bytes por píxel · KTX2: 1 byte por píxel</span>
        <span class="spacer" />
        <span>{{ statusText }}</span>
      </template>
      <span v-else>Sin carpeta cargada</span>
    </template>
  </Workspace>
</template>

<style scoped>
.brand { display: flex; flex-direction: column; line-height: 1.25; padding-right: 12px; margin-right: 4px; border-right: 1px solid var(--line); min-width: 0; }
.brand b { font-family: var(--font-display); font-size: 15px; }
.brand .folder { font-family: var(--font-mono); }
.brand span { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 320px; }
.spacer { flex: 1; }

.progress { padding: 8px 16px; display: flex; flex-direction: column; gap: 6px; background: var(--surface); border-bottom: 1px solid var(--line); }
.bar { height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
.bar > i { display: block; height: 100%; width: 0; background: var(--accent); transition: width .3s; }
.status { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; flex-wrap: wrap; }
.status span:last-child { color: var(--muted); font-variant-numeric: tabular-nums; }
.done { display: flex; align-items: center; gap: 8px 16px; flex-wrap: wrap; padding: 10px 16px; background: var(--ok-soft); border-bottom: 1px solid var(--line); }
.done > div { flex: 1 1 320px; display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
.done b { font-family: var(--font-display); font-size: 15px; color: var(--ok); }
.notice { margin: 0; border-radius: 0; border-bottom: 1px solid var(--line); font-size: 13px; padding: 8px 16px; }

.search { padding: 8px 12px; border-bottom: 1px solid var(--line); }
.search input { width: 100%; font: inherit; font-size: 13px; padding: 6px 10px; border-radius: 6px; border: 1px solid var(--line); background: var(--surface-2); color: var(--fg); }
.search input:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
.list-hint { margin: 0; padding: 8px 12px; font-size: 11px; color: var(--muted); }
.anims { list-style: none; margin: 0; padding: 4px 0; }

.empty { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 16px; padding: 32px; max-width: 760px; width: 100%; margin: 0 auto; }
.how { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.how li { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border-radius: var(--radius); background: var(--surface); border: 1px solid var(--line); }
.how b { font-family: var(--font-display); font-size: 14px; }
.how span { color: var(--muted); font-size: 13px; }
.how .n { font-family: var(--font-mono); color: var(--accent); font-size: 12px; }
.loading { margin: 0; padding: 24px; color: var(--muted); }

.facts { margin: 0; padding: 12px 14px; display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 6px 10px; font-size: 13px; }
.facts dt { color: var(--muted); }
.facts dd { margin: 0; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.facts .stale { color: var(--warn); font-size: 12px; }
.facts .mono { font-family: var(--font-mono); font-size: 12px; }
.about { margin: auto 0 0; padding: 12px 14px; font-size: 11px; color: var(--muted); border-top: 1px solid var(--line); }

@media (max-width: 760px) {
  .brand { border-right: 0; flex: 1 1 100%; }
  .brand span { max-width: none; }
  .spacer { display: none; }
  .how { grid-template-columns: minmax(0, 1fr); }
  .empty { padding: 16px; }
}
</style>
