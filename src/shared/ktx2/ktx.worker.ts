// Decodifica .ktx2 con libktx igual que el cargador de pixi.js (pixi.js/ktx2): mismo formato de GPU
// preferido y mismo transcodificado. Copia de su lógica, pero sin descargar nada de internet y
// funcionando también al abrir el HTML con file://.
import libktxSource from '@/vendor/libktx/libktx.js?raw';
import type { FromKtxWorker, KtxTextureOptions, ToKtxWorker } from './messages';

/* eslint-disable @typescript-eslint/no-explicit-any */
type LibKtx = any;

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ToKtxWorker>) => void) | null;
  postMessage(msg: FromKtxWorker, transfer?: Transferable[]): void;
};

const createLibKtx = new Function(`${libktxSource}\n;return LIBKTX;`)() as (opts: { wasmBinary: ArrayBuffer }) => Promise<LibKtx>;

// Mismo orden de preferencia que pixi.js
const PREFERRED = ['bc7-rgba-unorm', 'astc-4x4-unorm', 'etc2-rgba8unorm', 'bc3-rgba-unorm', 'rgba8unorm'];
const TO_BASIS: Record<string, string> = {
  'bc3-rgba-unorm': 'BC3_RGBA',
  'bc7-rgba-unorm': 'BC7_M5_RGBA',
  'etc2-rgba8unorm': 'ETC2_RGBA',
  'astc-4x4-unorm': 'ASTC_4x4_RGBA',
  rgba8unorm: 'RGBA32',
};
const GL_TO_GPU: Record<number, string> = {
  6408: 'rgba8unorm', 35907: 'rgba8unorm-srgb', 33779: 'bc3-rgba-unorm',
  36492: 'bc7-rgba-unorm', 37496: 'etc2-rgba8unorm', 37808: 'astc-4x4-unorm',
};
const VK_TO_GPU: Record<number, string> = { 23: 'rgb8unorm', 37: 'rgba8unorm', 43: 'rgba8unorm-srgb' };

let ktxPromise: Promise<LibKtx> | null = null;
let gpuFormat = 'rgba8unorm';

function rgbToRgba(level: Uint8Array): Uint8Array<ArrayBuffer> {
  const n = level.byteLength / 3;
  const out = new Uint32Array(n);
  for (let i = 0; i < n; ++i) out[i] = level[i * 3]! + (level[i * 3 + 1]! << 8) + (level[i * 3 + 2]! << 16) + 0xff000000;
  return new Uint8Array(out.buffer);
}

async function load(bytes: ArrayBuffer): Promise<KtxTextureOptions> {
  if (!ktxPromise) throw new Error('El decodificador KTX2 no está iniciado.');
  const ktx = await ktxPromise;
  const tex = new ktx.ktxTexture(new Uint8Array(bytes));
  try {
    let format: string;
    if (tex.needsTranscoding) {
      format = gpuFormat;
      const result = tex.transcodeBasis(ktx.TranscodeTarget[TO_BASIS[gpuFormat]!], 0);
      if (result !== ktx.ErrorCode.SUCCESS) throw new Error('No se pudo transcodificar el KTX2.');
    } else {
      format = (tex.classId === 2 ? VK_TO_GPU[tex.vkFormat] : GL_TO_GPU[tex.glInternalformat]) ?? '';
      if (!format) throw new Error('Formato de KTX2 no soportado.');
    }
    let resource: Uint8Array<ArrayBuffer>[] = [];
    for (let i = 0; i < tex.numLevels; i++) {
      const data = tex.getImageData(i, 0, 0) as Uint8Array;
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      resource.push(copy);
    }
    if (format === 'rgb8unorm' || format === 'rgb8unorm-srgb') {
      resource = resource.map(rgbToRgba);
      format = format.replace('rgb8', 'rgba8');
    }
    return { width: tex.baseWidth, height: tex.baseHeight, format, mipLevelCount: tex.numLevels, resource };
  } finally {
    tex.delete?.();
  }
}

scope.onmessage = async (e) => {
  const msg = e.data;
  try {
    if (msg.type === 'init') {
      gpuFormat = PREFERRED.find((f) => msg.supportedFormats.includes(f)) ?? 'rgba8unorm';
      ktxPromise ??= createLibKtx({ wasmBinary: msg.wasm });
      await ktxPromise;
      scope.postMessage({ type: 'ready' });
    } else if (msg.type === 'load') {
      const options = await load(msg.bytes);
      scope.postMessage({ type: 'load', id: msg.id, options }, options.resource.map((r) => r.buffer));
    }
  } catch (err) {
    scope.postMessage({ type: 'error', id: msg.type === 'load' ? msg.id : undefined, message: err instanceof Error ? err.message : String(err) });
  }
};
