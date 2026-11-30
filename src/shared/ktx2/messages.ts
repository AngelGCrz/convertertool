export type ToKtxWorker =
  | { type: 'init'; wasm: ArrayBuffer; supportedFormats: string[] }
  | { type: 'load'; id: number; bytes: ArrayBuffer };

export interface KtxTextureOptions {
  width: number;
  height: number;
  format: string;
  mipLevelCount: number;
  resource: Uint8Array<ArrayBuffer>[];
}

export type FromKtxWorker =
  | { type: 'ready' }
  | { type: 'load'; id: number; options: KtxTextureOptions }
  | { type: 'error'; id?: number; message: string };
