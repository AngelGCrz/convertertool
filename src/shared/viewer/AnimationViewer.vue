<script setup lang="ts">
// Visor de animaciones: Spine, secuencias de fotogramas o imágenes. Con dos versiones (p. ej. original y
// KTX2) las muestra sincronizadas: lado a lado o superpuestas con una cortina que se arrastra.
// Con `embedded` va dentro de la página (sin capa encima ni botón Cerrar); si no, se abre como ventana.
import { Application, Container, Graphics, Texture, TilingSprite } from 'pixi.js';
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { errorMessage } from '@/shared/format';
import { blendSummary, layersNote } from '@/shared/spine/blend';
// Registra en pixi los renderizadores de Spine 4.2/4.3 antes de crear el Application
// (pixi los toma al iniciarse; si llegan después, los Spine no se pueden dibujar)
import './runtimes';
import { TextureCache } from './textures';
import type { ViewerHandle, ViewerInput } from './types';

const props = withDefaults(defineProps<{ input: ViewerInput; embedded?: boolean; showTitle?: boolean }>(), { embedded: false, showTitle: true });
const emit = defineEmits<{ close: [] }>();

type Mode = 'side' | 'curtain';
type Background = 'checker' | 'dark' | 'light';

const host = useTemplateRef<HTMLDivElement>('host');
const dialog = useTemplateRef<HTMLDivElement>('dialog');

const loading = ref(true);
const error = ref('');
const handles = shallowRef<ViewerHandle[]>([]);

const state = reactive({
  animation: '',
  skin: '',
  loop: true,
  playing: true,
  speed: 1,
  time: 0,
  duration: 0,
  fps: 24,
  frame: '',
  mode: 'side' as Mode,
  background: 'checker' as Background,
  zoom: 1,
  panX: 0,
  panY: 0,
  curtain: 0.5,
  hideLayers: false,
});

const comparing = computed(() => props.input.sides.length > 1);
const animations = computed(() => handles.value[0]?.animations ?? []);
const skins = computed(() => handles.value[0]?.skins ?? []);
/** Solo Spine: modos de mezcla usados y capas de pantalla (p. ej. un negro que oscurece el juego) */
const info = computed(() => handles.value[0]?.info ?? null);
const blendText = computed(() => (info.value ? blendSummary(info.value) : ''));
const layerText = computed(() => (info.value ? layersNote(info.value) : ''));
/** Una imagen suelta: sin línea de tiempo ni FPS */
const isStill = computed(() => handles.value[0]?.frame?.().count === 1);
const hasFps = computed(() => !!handles.value[0]?.fps && !isStill.value);
const FPS_OPTIONS = [6, 8, 10, 12, 15, 20, 24, 25, 30, 48, 50, 60];
const SPEEDS = [0.1, 0.25, 0.5, 1, 1.5, 2];

let app: Application | null = null;
let disposed = false;
const cache = new TextureCache();
const panes: { pane: Container; bg: TilingSprite; world: Container; mask: Graphics }[] = [];
let bgTexture: Texture | null = null;
const fitScale = ref(1);
let fitCenter = { x: 0, y: 0 };

// ---------------------------------------------------------------------------
// Carga
// ---------------------------------------------------------------------------
onMounted(async () => {
  document.addEventListener('keydown', onKey);
  if (!props.embedded) {
    document.body.style.overflow = 'hidden';
    // El foco va al visor (no al botón Cerrar): así la barra espaciadora pausa en vez de cerrar
    dialog.value?.focus();
  }
  try {
    const el = host.value!;
    const a = new Application();
    await a.init({
      resizeTo: el,
      backgroundAlpha: 0,
      antialias: true,
      preference: 'webgl',
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    if (disposed) {
      a.destroy(true, { children: true });
      return;
    }
    app = a;
    el.prepend(a.canvas);

    const created: ViewerHandle[] = [];
    for (const side of props.input.sides) created.push(await side.create({ cache }));
    if (disposed) {
      created.forEach((h) => h.destroy());
      return;
    }
    for (const h of created) {
      const pane = new Container();
      // Fondo opaco dibujado por pixi, debajo de la animación: el juego siempre pinta sobre píxeles
      // opacos, y sobre un canvas transparente los slots additive/multiply dejan un recuadro negro.
      const bg = new TilingSprite({ texture: backgroundTexture() });
      const world = new Container();
      const mask = new Graphics();
      world.addChild(h.view);
      pane.addChild(bg, world, mask);
      pane.mask = mask;
      app.stage.addChild(pane);
      panes.push({ pane, bg, world, mask });
    }
    handles.value = created;

    const first = created[0]!;
    state.skin = first.skins.includes('default') ? 'default' : (first.skins[0] ?? '');
    state.animation = first.animations[0] ?? '';
    if (first.fps) state.fps = first.fps.get();
    applyAnimation();
    fit();

    app.renderer.on('resize', layout);
    app.ticker.add((t) => {
      if (state.playing) {
        const dt = (t.deltaMS / 1000) * state.speed;
        for (const h of handles.value) h.update(dt);
      }
      const h = handles.value[0];
      if (h) {
        state.time = h.time();
        const f = h.frame?.();
        state.frame = f ? `${f.index} / ${f.count}` : '';
      }
    });
  } catch (err) {
    error.value = `No se pudo cargar: ${errorMessage(err)}`;
  } finally {
    loading.value = false;
  }
});

// Con KeepAlive la herramienta sigue montada al ir a otra: mientras no se ve, ni teclas ni dibujo
onDeactivated(() => {
  document.removeEventListener('keydown', onKey);
  app?.ticker.stop();
});
onActivated(() => {
  document.removeEventListener('keydown', onKey);
  document.addEventListener('keydown', onKey);
  app?.ticker.start();
});

onBeforeUnmount(() => {
  disposed = true;
  document.removeEventListener('keydown', onKey);
  if (!props.embedded) document.body.style.overflow = '';
  for (const h of handles.value) h.destroy();
  app?.destroy(true, { children: true });
  app = null;
  bgTexture?.destroy(true);
  bgTexture = null;
  void cache.destroy();
});

// ---------------------------------------------------------------------------
// Animación (las dos versiones siempre a la vez)
// ---------------------------------------------------------------------------
function applyAnimation() {
  for (const h of handles.value) {
    if (state.skin) h.setSkin(state.skin);
    if (state.animation) h.setAnimation(state.animation, state.loop);
  }
  state.duration = handles.value[0]?.duration() ?? 0;
  state.time = 0;
}

watch(() => [state.animation, state.skin, state.loop], () => {
  applyAnimation();
  state.playing = true;
});
// Al cambiar de animación o skin se vuelve a encuadrar
watch(() => [state.animation, state.skin], () => fit());

watch(() => state.hideLayers, (hide) => {
  const names = hide ? (info.value?.layers ?? []) : [];
  for (const h of handles.value) h.setHiddenSlots?.(names);
  fit();
});

watch(() => state.fps, (fps) => {
  for (const h of handles.value) h.fps?.set(fps);
  state.duration = handles.value[0]?.duration() ?? 0;
});

function togglePlay() {
  const atEnd = !state.loop && state.duration > 0 && state.time >= state.duration - 1e-4;
  if (!state.playing && atEnd) seek(0);
  state.playing = !state.playing;
}

function seek(t: number) {
  for (const h of handles.value) h.seek(t);
  state.time = t;
}

function onScrub(e: Event) {
  state.playing = false;
  seek(Number((e.target as HTMLInputElement).value));
}

// ---------------------------------------------------------------------------
// Encuadre: zoom, desplazamiento y reparto de la pantalla
// ---------------------------------------------------------------------------
function paneRects(): { x: number; y: number; w: number; h: number }[] {
  if (!app) return [];
  const { width: W, height: H } = app.screen;
  const n = handles.value.length;
  if (n < 2) return [{ x: 0, y: 0, w: W, h: H }];
  if (state.mode === 'side') return [{ x: 0, y: 0, w: W / 2, h: H }, { x: W / 2, y: 0, w: W / 2, h: H }];
  return [{ x: 0, y: 0, w: W, h: H }, { x: 0, y: 0, w: W, h: H }];
}

function layout() {
  if (!app) return;
  const rects = paneRects();
  const W = app.screen.width;
  panes.forEach(({ bg, world, mask }, i) => {
    const r = rects[i]!;
    bg.position.set(r.x, r.y);
    bg.width = r.w;
    bg.height = r.h;
    // El dibujo de cuadros empieza en la esquina del escenario, no en la de cada mitad
    bg.tilePosition.set(-r.x, -r.y);
    world.scale.set(fitScale.value * state.zoom);
    world.position.set(r.x + r.w / 2 + state.panX - fitCenter.x * fitScale.value * state.zoom, r.y + r.h / 2 + state.panY - fitCenter.y * fitScale.value * state.zoom);
    mask.clear();
    if (comparing.value && state.mode === 'curtain') {
      const cut = W * state.curtain;
      if (i === 0) mask.rect(0, 0, cut, r.h);
      else mask.rect(cut, 0, W - cut, r.h);
    } else {
      mask.rect(r.x, r.y, r.w, r.h);
    }
    mask.fill(0xffffff);
  });
}

function fit() {
  const h = handles.value[0];
  const r = paneRects()[0];
  if (!h || !r) return;
  const b = h.animationBounds();
  const w = Math.max(1, b.width);
  const hh = Math.max(1, b.height);
  fitScale.value = Math.min(r.w / w, r.h / hh) * 0.85;
  fitCenter = { x: b.x + w / 2, y: b.y + hh / 2 };
  state.zoom = 1;
  state.panX = 0;
  state.panY = 0;
  layout();
}

function setZoom(z: number) {
  state.zoom = Math.min(20, Math.max(0.05, z));
  layout();
}

/** Zoom 1:1 (un píxel de la textura original = un píxel de pantalla) */
function actualSize() {
  fitScale.value = 1;
  setZoom(1);
}

// ---------------------------------------------------------------------------
// Fondo (cuadros, oscuro o claro), con los mismos colores que el CSS del escenario
// ---------------------------------------------------------------------------
function backgroundTexture(): Texture {
  if (bgTexture) return bgTexture;
  const css = host.value ? getComputedStyle(host.value) : null;
  const a = css?.getPropertyValue('--checker-a').trim() || '#e6e8ef';
  const b = css?.getPropertyValue('--checker-b').trim() || '#f7f8fb';
  const c = document.createElement('canvas');
  c.width = c.height = 20;
  const g = c.getContext('2d')!;
  if (state.background === 'checker') {
    g.fillStyle = b;
    g.fillRect(0, 0, 20, 20);
    // Igual que repeating-conic-gradient del CSS: el primer cuarto (color a) es el de arriba a la derecha
    g.fillStyle = a;
    g.fillRect(10, 0, 10, 10);
    g.fillRect(0, 10, 10, 10);
  } else {
    g.fillStyle = state.background === 'dark' ? '#16181f' : '#f5f5f5';
    g.fillRect(0, 0, 20, 20);
  }
  bgTexture = Texture.from(c);
  bgTexture.source.scaleMode = 'nearest';
  return bgTexture;
}

watch(() => state.background, () => {
  const old = bgTexture;
  bgTexture = null;
  const tex = backgroundTexture();
  for (const p of panes) p.bg.texture = tex;
  old?.destroy(true);
});

watch(() => state.mode, async () => {
  await nextTick();
  fit();
});

// Arrastrar para mover, rueda para zoom, arrastrar la cortina
let drag: { kind: 'pan' | 'curtain'; x: number; y: number; panX: number; panY: number } | null = null;

function onPointerDown(e: PointerEvent) {
  if (!host.value) return;
  const isHandle = (e.target as HTMLElement).closest('.curtain-handle');
  drag = { kind: isHandle ? 'curtain' : 'pan', x: e.clientX, y: e.clientY, panX: state.panX, panY: state.panY };
  host.value.setPointerCapture(e.pointerId);
}
function onPointerMove(e: PointerEvent) {
  if (!drag || !host.value) return;
  if (drag.kind === 'curtain') {
    const r = host.value.getBoundingClientRect();
    state.curtain = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  } else {
    state.panX = drag.panX + e.clientX - drag.x;
    state.panY = drag.panY + e.clientY - drag.y;
  }
  layout();
}
function onPointerUp() {
  drag = null;
}
function onWheel(e: WheelEvent) {
  e.preventDefault();
  setZoom(state.zoom * Math.exp(-e.deltaY * 0.0015));
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (!props.embedded) emit('close');
  }
  // Sobre un botón, desplegable o casilla, la barra espaciadora hace lo suyo
  else if (e.key === ' ' && !['SELECT', 'BUTTON', 'INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
    e.preventDefault();
    togglePlay();
  }
}

const fmtTime = (s: number) => s.toFixed(2).replace('.', ',') + ' s';
const zoomLabel = computed(() => `${Math.round(fitScale.value * state.zoom * 100)} %`);
</script>

<template>
  <div
    :class="embedded ? 'inline' : 'overlay'"
    :role="embedded ? 'region' : 'dialog'"
    :aria-modal="embedded ? undefined : 'true'"
    :aria-label="`Visor: ${input.title}`"
  >
    <div ref="dialog" class="viewer" tabindex="-1">
      <header v-if="showTitle || !embedded" class="top">
        <div class="title">
          <h2>{{ input.title }}</h2>
          <span v-if="input.meta" class="meta">{{ input.meta }}</span>
          <span v-if="blendText" class="meta" title="Modos de mezcla de los slots (cuántos slots usan cada uno)">Mezcla: {{ blendText }}</span>
        </div>
        <button v-if="!embedded" class="btn" type="button" @click="emit('close')">Cerrar</button>
      </header>

      <div v-if="layerText && !loading && !error" class="layers">
        <span>{{ layerText }}</span>
        <label class="field check"><input v-model="state.hideLayers" type="checkbox"> <span>Ocultar</span></label>
      </div>

      <div
        ref="host"
        class="stage"
        :class="[`bg-${state.background}`, { comparing, curtain: comparing && state.mode === 'curtain' }]"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @wheel="onWheel"
      >
        <template v-if="!loading && !error">
          <div v-for="(side, i) in input.sides" :key="side.label" class="label" :class="`label-${i}`">
            <b>{{ side.label }}</b>
            <span v-if="side.detail">{{ side.detail }}</span>
          </div>
          <div v-if="comparing && state.mode === 'side'" class="split" aria-hidden="true" />
          <div v-if="comparing && state.mode === 'curtain'" class="curtain-handle" :style="{ left: `${state.curtain * 100}%` }" aria-hidden="true">
            <span>‹ ›</span>
          </div>
        </template>
        <div v-if="loading" class="msg">Cargando…</div>
        <div v-if="error" class="msg bad">{{ error }}</div>
      </div>

      <div class="controls" :class="{ disabled: loading || !!error }">
        <div v-if="!isStill" class="row">
          <button class="btn icon" type="button" :aria-label="state.playing ? 'Pausar' : 'Reproducir'" @click="togglePlay">
            <svg v-if="state.playing" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
            <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          </button>
          <button class="btn icon" type="button" aria-label="Volver al principio" @click="seek(0)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z" /></svg>
          </button>
          <input
            class="timeline"
            type="range"
            min="0"
            :max="state.duration || 0"
            step="0.001"
            :value="state.time"
            aria-label="Tiempo"
            @input="onScrub"
          >
          <span class="time">
            <template v-if="state.frame">Fotograma {{ state.frame }} · </template>{{ fmtTime(state.time) }} / {{ fmtTime(state.duration) }}
          </span>
        </div>
        <div class="row wrap">
          <label v-if="animations.length > 1" class="field">
            <span>Animación</span>
            <select v-model="state.animation">
              <option v-for="a in animations" :key="a" :value="a">{{ a }}</option>
            </select>
          </label>
          <label v-if="skins.length > 1" class="field">
            <span>Skin</span>
            <select v-model="state.skin">
              <option v-for="s in skins" :key="s" :value="s">{{ s }}</option>
            </select>
          </label>
          <label v-if="hasFps" class="field">
            <span>FPS</span>
            <select v-model.number="state.fps">
              <option v-for="f in FPS_OPTIONS" :key="f" :value="f">{{ f }}</option>
            </select>
          </label>
          <label v-if="!isStill" class="field check"><input v-model="state.loop" type="checkbox"> <span>Repetir</span></label>
          <label v-if="!isStill" class="field">
            <span>Velocidad</span>
            <select v-model.number="state.speed">
              <option v-for="s in SPEEDS" :key="s" :value="s">{{ String(s).replace('.', ',') }}×</option>
            </select>
          </label>

          <div v-if="comparing" class="seg" role="radiogroup" aria-label="Vista">
            <label><input v-model="state.mode" type="radio" value="side"><span>Lado a lado</span></label>
            <label><input v-model="state.mode" type="radio" value="curtain"><span>Cortina</span></label>
          </div>
          <div class="seg" role="radiogroup" aria-label="Fondo">
            <label title="Cuadros"><input v-model="state.background" type="radio" value="checker"><span class="sw sw-checker" /></label>
            <label title="Oscuro"><input v-model="state.background" type="radio" value="dark"><span class="sw sw-dark" /></label>
            <label title="Claro"><input v-model="state.background" type="radio" value="light"><span class="sw sw-light" /></label>
          </div>
          <div class="zoom">
            <button class="btn small" type="button" aria-label="Alejar" @click="setZoom(state.zoom / 1.25)">−</button>
            <span class="zoom-val">{{ zoomLabel }}</span>
            <button class="btn small" type="button" aria-label="Acercar" @click="setZoom(state.zoom * 1.25)">+</button>
            <button class="btn small" type="button" @click="fit">Ajustar</button>
            <button class="btn small" type="button" @click="actualSize">1:1</button>
          </div>
        </div>
        <p class="hint">Arrastra para mover · rueda para acercar<template v-if="!isStill"> · espacio para pausar</template><template v-if="!embedded"> · Esc para cerrar</template></p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 100; background: rgb(0 0 0 / .55); display: flex; padding: 16px; }
.inline { flex: 1; min-height: 0; display: flex; }
.inline .viewer { border: 0; border-radius: 0; background: var(--bg); }
.inline .top { padding: 8px 14px; background: var(--surface); }
.inline .controls { background: var(--surface); }
.inline .stage { min-height: 320px; }
.viewer:focus { outline: none; }
.viewer { flex: 1; min-width: 0; display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px; border-bottom: 1px solid var(--line); }
.title { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; min-width: 0; }
.title h2 { margin: 0; font-family: var(--font-display); font-size: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta { font-family: var(--font-mono); font-size: 12px; color: var(--muted); white-space: nowrap; }
.layers { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 14px; font-size: 13px; background: var(--surface-2); border-bottom: 1px solid var(--line); }
.layers .field > span { color: var(--fg); }

.stage { position: relative; flex: 1; min-height: 240px; overflow: hidden; touch-action: none; cursor: grab; user-select: none; }
.stage:active { cursor: grabbing; }
.stage :deep(canvas) { position: absolute; inset: 0; display: block; }
.bg-checker { background: repeating-conic-gradient(var(--checker-a) 0 25%, var(--checker-b) 0 50%) 0 0 / 20px 20px; }
.bg-dark { background: #16181f; }
.bg-light { background: #f5f5f5; }

.label { position: absolute; top: 10px; z-index: 1; display: flex; flex-direction: column; padding: 6px 10px; border-radius: 8px; background: var(--surface); border: 1px solid var(--line); font-size: 13px; pointer-events: none; }
.label b { font-family: var(--font-display); }
.label span { color: var(--muted); font-size: 12px; }
.label-0 { left: 10px; }
.label-1 { left: calc(50% + 10px); }
.curtain .label-1 { left: auto; right: 10px; text-align: right; }
.split { position: absolute; top: 0; bottom: 0; left: 50%; width: 2px; margin-left: -1px; background: var(--line); pointer-events: none; }
.curtain-handle { position: absolute; top: 0; bottom: 0; width: 24px; margin-left: -12px; cursor: ew-resize; z-index: 2; display: flex; align-items: center; justify-content: center; }
.curtain-handle::before { content: ""; position: absolute; top: 0; bottom: 0; left: 11px; width: 2px; background: var(--accent); }
.curtain-handle span { position: relative; background: var(--accent); color: var(--accent-fg); font-size: 12px; font-weight: 700; padding: 6px 4px; border-radius: 6px; }
.msg { position: absolute; inset: 0; display: grid; place-items: center; padding: 24px; text-align: center; color: var(--fg); background: var(--surface); }
.msg.bad { color: var(--bad); }

.controls { border-top: 1px solid var(--line); padding: 10px 14px; display: flex; flex-direction: column; gap: 10px; }
.controls.disabled { opacity: .5; pointer-events: none; }
.row { display: flex; align-items: center; gap: 10px; }
.row.wrap { flex-wrap: wrap; gap: 10px 16px; }
.timeline { flex: 1; min-width: 80px; accent-color: var(--accent); }
.time { font-variant-numeric: tabular-nums; font-size: 13px; color: var(--muted); white-space: nowrap; }
.btn.icon { padding: 8px; }
.btn.icon svg { width: 20px; height: 20px; fill: currentColor; }
.btn.small { padding: 6px 10px; font-size: 13px; }
.field { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.field > span { color: var(--muted); }
.field select { font: inherit; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--surface); color: var(--fg); max-width: 220px; }
.field.check { cursor: pointer; }
.zoom { display: flex; align-items: center; gap: 6px; }
.zoom-val { min-width: 52px; text-align: center; font-variant-numeric: tabular-nums; font-size: 13px; }

.seg { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: var(--surface); }
.seg label { position: relative; }
.seg input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
.seg span { display: block; padding: 6px 10px; font-size: 13px; }
.seg label + label span { border-left: 1px solid var(--line); }
.seg input:checked + span { background: var(--accent); color: var(--accent-fg); font-weight: 600; }
.seg input:focus-visible + span { outline: 3px solid var(--accent); outline-offset: -3px; }
.sw { width: 34px; height: 30px; padding: 0 !important; }
.sw::after { content: ""; display: block; margin: 7px auto; width: 16px; height: 16px; border-radius: 4px; border: 1px solid var(--line); }
.sw-checker::after { background: repeating-conic-gradient(#ccc 0 25%, #fff 0 50%) 0 0 / 8px 8px; }
.sw-dark::after { background: #16181f; }
.sw-light::after { background: #f5f5f5; }

@media (max-width: 640px) {
  .overlay { padding: 0; }
  .inline .stage { min-height: 300px; height: 55vh; flex: none; }
  .viewer { border-radius: 0; border: 0; }
  .label-1 { left: auto; right: 10px; text-align: right; }
}
</style>
