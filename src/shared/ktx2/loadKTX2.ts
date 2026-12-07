// Carga un .ktx2 como textura de pixi.js, igual que los juegos: `pixi.js/ktx2` sin arreglos. pixi marca todo KTX2
// como 'no-premultiply-alpha' e ignora el "pma: true" del .atlas, así que el visor hace lo mismo: lo que se ve aquí
// es lo que se verá en el juego (también los cortes si las páginas vienen premultiplicadas).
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

/** Textura con alfa sin premultiplicar, como la deja pixi.js/ktx2 en el juego */
export async function loadKTX2Texture(bytes: Uint8Array): Promise<Texture> {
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
    // Como pixi.js/ktx2: siempre 'no-premultiply-alpha', diga lo que diga el .atlas
    alphaMode: 'no-premultiply-alpha',
  });
  return new Texture({ source });
}
