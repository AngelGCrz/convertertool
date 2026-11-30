<script setup lang="ts">
// Zona para cargar archivos: arrastrar a cualquier parte de la página, elegir carpeta o archivos sueltos.
import { onActivated, onDeactivated, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import { entriesFromDrop, entriesFromInput, type FileEntry } from '@/shared/files';

const props = withDefaults(
  defineProps<{
    title: string;
    /** Extensiones para el selector de archivos sueltos, p. ej. ".atlas,.png" */
    accept?: string;
    disabled?: boolean;
  }>(),
  { accept: '', disabled: false },
);
const emit = defineEmits<{ files: [entries: FileEntry[]] }>();

const over = ref(false);
const folderInput = useTemplateRef<HTMLInputElement>('folderInput');
const filesInput = useTemplateRef<HTMLInputElement>('filesInput');

function onInputChange(e: Event) {
  const input = e.target as HTMLInputElement;
  if (input.files?.length) emit('files', entriesFromInput(input.files));
  input.value = '';
}

function onDragOver(e: DragEvent) {
  e.preventDefault();
  if (!props.disabled) over.value = true;
}
function onDragLeave(e: DragEvent) {
  e.preventDefault();
  if (e.target === document.documentElement) over.value = false;
}
async function onDrop(e: DragEvent) {
  e.preventDefault();
  over.value = false;
  if (props.disabled || !e.dataTransfer) return;
  const entries = await entriesFromDrop(e.dataTransfer);
  if (entries.length) emit('files', entries);
}

const listeners = [
  ['dragenter', onDragOver],
  ['dragover', onDragOver],
  ['dragleave', onDragLeave],
  ['drop', onDrop],
] as const;
// Los eventos se escuchan en toda la página, solo mientras esta zona está visible
// (con KeepAlive la herramienta sigue montada aunque se navegue a otra).
function listen(on: boolean) {
  for (const [type, fn] of listeners) {
    if (on) document.addEventListener(type, fn);
    else document.removeEventListener(type, fn);
  }
}
onMounted(() => listen(true));
onActivated(() => listen(true));
onDeactivated(() => listen(false));
onUnmounted(() => listen(false));
</script>

<template>
  <section class="drop" :class="{ over }" :aria-label="title">
    <svg class="drop-icon" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 14a4 4 0 0 1 4-4h9l4 5h15a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" />
      <path d="M24 33V21m-5 5 5-5 5 5" />
    </svg>
    <h2>{{ title }}</h2>
    <p><slot /></p>
    <div class="buttons">
      <button class="btn primary" type="button" :disabled="disabled" @click="folderInput?.click()">Elegir carpeta</button>
      <button class="btn" type="button" :disabled="disabled" @click="filesInput?.click()">Elegir archivos sueltos</button>
    </div>
    <input ref="folderInput" type="file" webkitdirectory multiple hidden @change="onInputChange">
    <input ref="filesInput" type="file" multiple :accept="accept" hidden @change="onInputChange">
  </section>
</template>

<style scoped>
.drop {
  border: 2px dashed var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  padding: 36px 24px;
  display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center;
  transition: border-color .15s, background .15s;
}
.drop.over { border-color: var(--accent); background: var(--accent-soft); }
.drop h2 { font-family: var(--font-display); font-size: 21px; margin: 0; }
.drop p { margin: 0; color: var(--muted); max-width: 52ch; }
.buttons { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
.drop-icon { width: 52px; height: 52px; color: var(--accent); }
</style>
