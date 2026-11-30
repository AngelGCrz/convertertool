// Mensajes entre la página y el worker que codifica a KTX2.

export type ToWorker =
  | { type: 'init'; wasm: ArrayBuffer }
  | { type: 'encode'; id: number; rgba: ArrayBuffer; width: number; height: number };

export type FromWorker =
  | { type: 'ready' }
  | { type: 'done'; id: number; ktx2: ArrayBuffer }
  | { type: 'error'; id?: number; message: string };
