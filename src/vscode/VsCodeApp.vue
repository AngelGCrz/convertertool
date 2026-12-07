<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef } from 'vue';
import type { FileEntry } from '@/shared/files';
import ViewerTool from '@/tools/viewer/ViewerTool.vue';
import type { FromWebview, ToWebview } from './messages';

const vscode = acquireVsCodeApi();
const send = (msg: FromWebview) => vscode.postMessage(msg);

const title = ref('');
const reading = ref(true);
const error = ref('');
const files = shallowRef<{ entries: FileEntry[]; focus?: string } | null>(null);

/** Bytes tal como llegan: Uint8Array, o un Buffer de Node pasado a JSON ({type:'Buffer',data:[…]}) si la extensión no lo convirtió */
function toBytes(b: unknown): Uint8Array<ArrayBuffer> {
  if (b instanceof Uint8Array) return b as Uint8Array<ArrayBuffer>;
  if (b instanceof ArrayBuffer) return new Uint8Array(b);
  const data = (b as { data?: unknown } | null)?.data;
  if (Array.isArray(data)) return Uint8Array.from(data as number[]);
  throw new Error('La extensión envió un archivo en un formato que el visor no entiende.');
}

function onMessage(e: MessageEvent<ToWebview>) {
  const msg = e.data;
  if (msg.type === 'loading') {
    reading.value = true;
    error.value = '';
  } else if (msg.type === 'error') {
    reading.value = false;
    error.value = msg.message;
  } else if (msg.type === 'load') {
    reading.value = false;
    error.value = '';
    title.value = msg.title;
    const entries = msg.files.map((f) => ({ path: f.path, file: new File([toBytes(f.bytes)], f.path.split('/').pop()!) }));
    files.value = { entries, focus: msg.focus };
  }
}

onMounted(() => {
  window.addEventListener('message', onMessage);
  send({ type: 'ready' });
});
onUnmounted(() => window.removeEventListener('message', onMessage));
</script>

<template>
  <main class="vsc">
    <template v-if="!files">
      <p v-if="reading" class="hint" role="status">Leyendo archivos…</p>
    </template>
    <div v-if="error" class="notice bad" role="alert">
      {{ error }}
      <button class="linklike" type="button" @click="send({ type: 'pick' })">Elegir otra carpeta</button>
    </div>
    <ViewerTool v-if="files" embedded :files="files" :subtitle="title" @again="send({ type: 'pick' })">
      <template #actions>
        <button class="tool-btn" type="button" title="Vuelve a leer los archivos del disco" @click="send({ type: 'reload' })">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>
          Recargar
        </button>
      </template>
    </ViewerTool>
  </main>
</template>

<style scoped>
.vsc { min-height: 100vh; display: flex; flex-direction: column; }
.hint { margin: 0; padding: 24px; }
.notice { margin: 0; border-radius: 0; }
.notice .linklike { margin-left: 8px; }
</style>
