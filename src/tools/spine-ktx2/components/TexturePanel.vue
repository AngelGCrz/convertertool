<script setup lang="ts">
// Panel "Texture" al estilo de TexturePacker. Muestra las opciones de la animación elegida (las de su conversión, si ya está convertida).
import { computed } from 'vue';
import InfoTip from '@/shared/components/InfoTip.vue';
import { ALPHA_MODES, FOR_GAME_HINT, FOR_GAME_OFF_WARN, gameApplies, MAX_SIZES, PIXEL_FORMATS, qualityHint, TEXTURE_FORMATS, type TextureSettings } from '../settings';

const props = defineProps<{ disabled: boolean; /** Línea bajo el título: de qué animación son estas opciones */ note?: string; noteWarn?: boolean }>();
const model = defineModel<TextureSettings>({ required: true });

function set<K extends keyof TextureSettings>(key: K, value: TextureSettings[K]) {
  model.value = { ...model.value, [key]: value };
}

const textureFormat = computed(() => TEXTURE_FORMATS.find((o) => o.value === model.value.textureFormat));
const pixelFormat = computed(() => PIXEL_FORMATS.find((o) => o.value === model.value.pixelFormat));
const alpha = computed(() => ALPHA_MODES.find((o) => o.value === model.value.alpha));

function onSelect<K extends 'textureFormat' | 'pixelFormat' | 'alpha'>(key: K, e: Event) {
  const v = (e.target as HTMLSelectElement).value;
  set(key, (v || null) as TextureSettings[K]);
}
function onSize(key: 'maxWidth' | 'maxHeight', e: Event) {
  const v = (e.target as HTMLSelectElement).value;
  set(key, v ? Number(v) : null);
}
function onForGame(e: Event) {
  set('forGame', (e.target as HTMLInputElement).checked);
}
function onQuality(e: Event) {
  set('quality', Number((e.target as HTMLInputElement).value));
}
</script>

<template>
  <fieldset class="texture" :disabled="props.disabled">
    <legend class="ws-head">Texture settings</legend>
    <p v-if="note" class="for" :class="{ warn: noteWarn }">{{ note }}</p>

    <div class="row">
      <span id="tex-max" class="name">Max size</span>
      <span class="field">
        <span class="size">
          <select
            :value="model.maxWidth ?? ''"
            :class="{ unset: model.maxWidth === null }"
            aria-label="Max size: ancho"
            @change="onSize('maxWidth', $event)"
          >
            <option value="" disabled>Ancho…</option>
            <option v-for="n in MAX_SIZES" :key="n" :value="n">{{ n }}</option>
          </select>
          <span aria-hidden="true">×</span>
          <select
            :value="model.maxHeight ?? ''"
            :class="{ unset: model.maxHeight === null }"
            aria-label="Max size: alto"
            @change="onSize('maxHeight', $event)"
          >
            <option value="" disabled>Alto…</option>
            <option v-for="n in MAX_SIZES" :key="n" :value="n">{{ n }}</option>
          </select>
        </span>
        <small>Las páginas más grandes se reducen a la mitad (ancho y alto a la vez) hasta caber.</small>
      </span>
    </div>

    <label class="row" for="tex-format">
      <span class="name">Texture format</span>
      <span class="field">
        <select id="tex-format" :value="model.textureFormat ?? ''" :class="{ unset: !model.textureFormat }" @change="onSelect('textureFormat', $event)">
          <option value="" disabled>Elige…</option>
          <option v-for="o in TEXTURE_FORMATS" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <small v-if="textureFormat">{{ textureFormat.hint }}</small>
      </span>
    </label>

    <label class="row" for="tex-pixel">
      <span class="name">Pixel format</span>
      <span class="field">
        <select id="tex-pixel" :value="model.pixelFormat ?? ''" :class="{ unset: !model.pixelFormat }" @change="onSelect('pixelFormat', $event)">
          <option value="" disabled>Elige…</option>
          <option v-for="o in PIXEL_FORMATS" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <small v-if="pixelFormat">{{ pixelFormat.hint }}</small>
      </span>
    </label>

    <div class="row">
      <label class="name" for="tex-quality">Basis quality</label>
      <span class="field">
        <span class="slider">
          <input
            id="tex-quality"
            type="range"
            min="0"
            max="100"
            step="1"
            :value="model.quality ?? 50"
            :class="{ unset: model.quality === null }"
            :aria-valuetext="model.quality === null ? 'Sin elegir' : String(model.quality)"
            @input="onQuality"
          >
          <output for="tex-quality" :class="{ unset: model.quality === null }">{{ model.quality ?? '—' }}</output>
        </span>
        <span class="ends" aria-hidden="true"><span>Menos peso</span><span>Más calidad</span></span>
        <small>{{ model.quality === null ? 'Sin elegir: mueve la barra o haz clic en ella.' : qualityHint(model.pixelFormat, model.quality) }}</small>
      </span>
    </div>

    <div class="row">
      <span class="name">
        <label for="tex-alpha">Transparency</label>
        <InfoTip label="Qué hace cada opción de Transparency">
          <b class="tip-title">Transparency: cómo queda en el juego</b>
          <span v-for="o in ALPHA_MODES" :key="o.value" class="tip-row" :class="{ on: o.value === model.alpha }">
            <b>{{ o.label }}</b> {{ o.tip }}
          </span>
          <span class="tip-foot">Con Keep, Clear o Reduce, marca <b>Optimizar para Pixi</b> si la animación usa slots Multiply o Screen.</span>
          <span class="tip-foot">Exportación recomendada desde Spine: <b>Bleed</b> activado y <b>Premultiply alpha</b> desactivado.</span>
        </InfoTip>
      </span>
      <span class="field">
        <select id="tex-alpha" :value="model.alpha ?? ''" :class="{ unset: !model.alpha }" title="Transparency handling" @change="onSelect('alpha', $event)">
          <option value="" disabled>Elige…</option>
          <option v-for="o in ALPHA_MODES" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <small v-if="alpha">{{ alpha.hint }}</small>
        <small v-if="alpha?.warn" class="warn">{{ alpha.warn }}</small>
        <span class="check">
          <label :class="{ off: !gameApplies(model.alpha) }">
            <input type="checkbox" :checked="model.forGame && gameApplies(model.alpha)" :disabled="!gameApplies(model.alpha)" @change="onForGame">
            Optimizar para Pixi
          </label>
          <InfoTip label="Qué hace Optimizar para Pixi">
            <b class="tip-title">Optimizar para Pixi</b>
            <span class="tip-p">El juego carga los KTX2 sin premultiplicar. Así dibuja bien los slots Normal y Additive, pero los Multiply muestran el recuadro de su imagen y los Screen oscurecen lo que hay debajo.</span>
            <span class="tip-p">Esta casilla premultiplica solo las imágenes de slots Multiply y Screen; las demás quedan como elige Transparency. El .atlas queda sin "pma". Resultado: se ve igual que el PNG.</span>
            <span class="tip-foot">Solo con Keep, Clear o Reduce. Recomendado: Reduce border artifacts + esta casilla.</span>
          </InfoTip>
        </span>
        <template v-if="gameApplies(model.alpha)">
          <small v-if="model.forGame">{{ FOR_GAME_HINT }}</small>
          <small v-else class="warn">{{ FOR_GAME_OFF_WARN }}</small>
        </template>
      </span>
    </div>
  </fieldset>
</template>

<style scoped>
.texture { margin: 0; padding: 0 0 14px; border: 0; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.texture[disabled] { opacity: .7; }
.for { margin: 0; padding: 8px 14px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line); }
.for.warn { color: var(--warn); background: var(--warn-soft); }
legend { float: left; width: 100%; margin-bottom: 2px; }
.row { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: 4px 10px; align-items: start; padding: 0 14px; }
.name { padding-top: 7px; font-size: 13px; color: var(--muted); display: flex; align-items: center; gap: 6px; }
.tip-title { display: block; margin-bottom: 6px; font-size: 12px; }
.tip-row { display: block; padding: 4px 6px; margin: 0 -6px; border-radius: 4px; color: var(--muted); }
.tip-row b { color: var(--fg); font-weight: 600; }
.tip-row.on { background: var(--accent-soft); color: var(--fg); }
.tip-p { display: block; margin-bottom: 6px; color: var(--muted); }
.check { display: flex; align-items: center; gap: 6px; margin-top: 4px; }
.check label { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer; }
.check label.off { color: var(--muted); cursor: not-allowed; }
.check input { accent-color: var(--accent); width: 15px; height: 15px; margin: 0; }
.check input:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.tip-foot { display: block; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); color: var(--muted); }
.field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
small { color: var(--muted); font-size: 12px; line-height: 1.45; }
small.warn { color: var(--warn); background: var(--warn-soft); padding: 6px 10px; border-radius: 6px; }

select {
  font: inherit; font-size: 13px; color: var(--fg); background: var(--surface-2);
  border: 1px solid var(--line); border-radius: 6px; padding: 6px 8px; width: 100%;
}
select:focus-visible, input[type="range"]:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
select.unset { color: var(--muted); border: 1px dashed var(--warn); }

.size { display: flex; align-items: center; gap: 6px; }
.size select { flex: 1; min-width: 0; font-variant-numeric: tabular-nums; }
.size > span { color: var(--muted); }
.slider { display: flex; align-items: center; gap: 8px; }
.slider input { flex: 1; min-width: 0; accent-color: var(--accent); }
/* Sin elegir: se oculta el tirador para que no parezca que hay un valor puesto */
.slider input.unset { accent-color: var(--line); }
.slider input.unset::-webkit-slider-thumb { opacity: 0; }
.slider input.unset::-moz-range-thumb { opacity: 0; }
.ends { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); padding-right: 36px; }
output { font-family: var(--font-mono); font-variant-numeric: tabular-nums; min-width: 3ch; text-align: right; font-weight: 600; }
output.unset { color: var(--muted); }
</style>
