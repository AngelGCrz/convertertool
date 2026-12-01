// Grupo de workers con el encoder de Basis Universal. Se crea una sola vez y se reutiliza.
import wasmUrl from '@/vendor/basis/basis_encoder.wasm?url';
import EncoderWorker from './basis.worker?worker';
import type { EncodeParams } from '../settings';
import type { FromWorker, ToWorker } from './messages';

export interface EncodeJob {
  rgba: ArrayBuffer;
  width: number;
  height: number;
  params: EncodeParams;
}

/** Un worker de codificación. Las peticiones se identifican por id, así que admite varias a la vez. */
export class KTX2Encoder {
  private nextId = 1;
  private pending = new Map<number, { resolve: (b: Uint8Array<ArrayBuffer>) => void; reject: (e: Error) => void }>();

  private constructor(private readonly worker: Worker) {
    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      const msg = e.data;
      if (msg.type === 'ready' || msg.id === undefined) return;
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      if (msg.type === 'done') p.resolve(new Uint8Array(msg.ktx2));
      else p.reject(new Error(msg.message));
    };
    worker.onerror = (e) => {
      const err = new Error(e.message || 'Error en el codificador');
      for (const p of this.pending.values()) p.reject(err);
      this.pending.clear();
    };
  }

  static start(wasm: ArrayBuffer): Promise<KTX2Encoder> {
    const worker = new EncoderWorker();
    return new Promise((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<FromWorker>) => {
        if (e.data.type === 'ready') resolve(new KTX2Encoder(worker));
        else if (e.data.type === 'error') reject(new Error(e.data.message));
      };
      worker.onerror = (e) => reject(new Error(e.message || 'No se pudo iniciar el codificador'));
      const msg: ToWorker = { type: 'init', wasm };
      worker.postMessage(msg, [wasm]);
    });
  }

  /** Codifica RGBA. `job.rgba` se transfiere al worker y queda inutilizable aquí. */
  encode(job: EncodeJob): Promise<Uint8Array<ArrayBuffer>> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const msg: ToWorker = { type: 'encode', id, rgba: job.rgba, width: job.width, height: job.height, params: job.params };
      this.worker.postMessage(msg, [job.rgba]);
    });
  }
}

let poolPromise: Promise<KTX2Encoder[]> | null = null;

/** Crea (una vez) entre 1 y 3 workers, dejando al menos un núcleo libre para la página. */
export function getEncoderPool(): Promise<KTX2Encoder[]> {
  poolPromise ??= (async () => {
    const res = await fetch(wasmUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const wasm = await res.arrayBuffer();
    const cores = navigator.hardwareConcurrency || 4;
    const count = Math.max(1, Math.min(3, cores - 1));
    return Promise.all(Array.from({ length: count }, () => KTX2Encoder.start(wasm.slice(0))));
  })();
  poolPromise.catch(() => {
    poolPromise = null;
  });
  return poolPromise;
}
