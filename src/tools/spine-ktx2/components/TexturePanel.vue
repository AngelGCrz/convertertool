<script setup lang="ts">
// Panel "Texture" al estilo de TexturePacker. Todo empieza sin elegir; no hay valores por defecto.
import { computed } from 'vue';
import { ALPHA_MODES, MAX_SIZES, PIXEL_FORMATS, qualityHint, TEXTURE_FORMATS, type TextureSettings } from '../settings';

const props = defineProps<{ disabled: boolean }>();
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
function onQuality(e: Event) {
  set('quality', Number((e.target as HTMLInputElement).value));
}
</script>

<template>
  <fieldset class="texture panel" :disabled="props.disabled">
    <legend>Texture</legend>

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
          <span class="unit">px</span>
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
          <span class="end">Menos peso</span>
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
          <span class="end">Más calidad</span>
          <output for="tex-quality" :class="{ unset: model.quality === null }">{{ model.quality ?? '—' }}</output>
        </span>
        <small>{{ model.quality === null ? 'Sin elegir: mueve la barra o haz clic en ella.' : qualityHint(model.pixelFormat, model.quality) }}</small>
      </span>
    </div>

    <label class="row" for="tex-alpha">
      <span class="name">Transparency handling</span>
      <span class="field">
        <select id="tex-alpha" :value="model.alpha ?? ''" :class="{ unset: !model.alpha }" @change="onSelect('alpha', $event)">
          <option value="" disabled>Elige…</option>
          <option v-for="o in ALPHA_MODES" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <small v-if="alpha">{{ alpha.hint }}</small>
        <small v-if="alpha?.warn" class="warn">{{ alpha.warn }}</small>
      </span>
    </label>
  </fieldset>
</template>

<style scoped>
.texture { margin: 0; padding: 14px 18px 16px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.texture[disabled] { opacity: .7; }
legend { font-family: var(--font-display); font-weight: 600; font-size: 15px; padding: 0 6px; }
.row { display: grid; grid-template-columns: 190px minmax(0, 1fr); gap: 4px 14px; align-items: start; }
.name { font-weight: 600; padding-top: 7px; font-size: 14px; }
.field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
small { color: var(--muted); font-size: 13px; }
small.warn { color: var(--warn); background: var(--warn-soft); padding: 6px 10px; border-radius: 6px; }

select {
  font: inherit; font-size: 14px; color: var(--fg); background: var(--surface);
  border: 1px solid var(--line); border-radius: 8px; padding: 7px 10px; max-width: 340px;
}
select:focus-visible, input[type="range"]:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
select.unset { color: var(--muted); border-style: dashed; }

.size { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.size select { min-width: 96px; font-variant-numeric: tabular-nums; }
.size .unit { color: var(--muted); font-size: 13px; }
.slider { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; max-width: 520px; }
.slider .end { font-size: 12px; color: var(--muted); white-space: nowrap; }
.slider input { flex: 1 1 160px; accent-color: var(--accent); }
/* Sin elegir: se oculta el tirador para que no parezca que hay un valor puesto */
.slider input.unset { accent-color: var(--line); }
.slider input.unset::-webkit-slider-thumb { opacity: 0; }
.slider input.unset::-moz-range-thumb { opacity: 0; }
output { font-family: var(--font-mono); font-variant-numeric: tabular-nums; min-width: 3ch; text-align: right; font-weight: 600; }
output.unset { color: var(--muted); }

@media (max-width: 640px) {
  .row { grid-template-columns: minmax(0, 1fr); }
  .name { padding-top: 0; }
}
</style>
