// Carga un .ktx2 como textura de pixi.js, igual que el juego: `pixi.js/ktx2` + el arreglo que respeta "pma: true"
// del .atlas (envoltorio de loadKTX2 que pone alphaMode 'premultiplied-alpha' cuando spine-pixi lo pide).
import { CompressedSource, getSupportedTextureFormats, Texture, type TEXTURE_FORMATS } from 'pixi.js';
import wasmUrl from '@/vendor/libktx/libktx.wasm?url';
import KtxWorker from './ktx.worker?worker';
import type { FromKtxWorker, KtxTextureOptions, ToKtxWorker } from './messages';

let workerPromise: Promise<Worker> | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (o: KtxTextureOptions) => void; reject: (e: Error) => void }>();

function getWorker(): Promise<Worker> {
  workerPromise ??= (async () => {
    const [wasm, supportedFormats] = await Promise.all([
      fetch(wasmUrl).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      }),
      getSupportedTextureFormats(),
    ]);
    const worker = new KtxWorker();
    await new Promise<void>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<FromKtxWorker>) => {
        if (e.data.type === 'ready') resolve();
        else if (e.data.type === 'error') reject(new Error(e.data.message));
      };
      worker.onerror = (e) => reject(new Error(e.message || 'No se pudo iniciar el decodificador KTX2'));
      const msg: ToKtxWorker = { type: 'init', wasm, supportedFormats: [...supportedFormats] };
      worker.postMessage(msg, [wasm]);
    });
    worker.onmessage = (e: MessageEvent<FromKtxWorker>) => {
      const msg = e.data;
      if (msg.type === 'ready' || msg.id === undefined) return;
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.type === 'load') p.resolve(msg.options);
      else p.reject(new Error(msg.message));
    };
    return worker;
  })();
  workerPromise.catch(() => {
    workerPromise = null;
  });
  return workerPromise;
}

/** @param pma la página viene premultiplicada ("pma: true" en el .atlas de Spine) */
export async function loadKTX2Texture(bytes: Uint8Array, pma = false): Promise<Texture> {
  const worker = await getWorker();
  const id = nextId++;
  const copy = bytes.slice().buffer;
  const options = await new Promise<KtxTextureOptions>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const msg: ToKtxWorker = { type: 'load', id, bytes: copy };
    worker.postMessage(msg, [copy]);
  });
  const source = new CompressedSource({
    ...options,
    format: options.format as TEXTURE_FORMATS,
    // pixi.js/ktx2 siempre pone 'no-premultiply-alpha'; el arreglo del juego lo cambia si el .atlas dice pma
    alphaMode: pma ? 'premultiplied-alpha' : 'no-premultiply-alpha',
  });
  return new Texture({ source });
}
