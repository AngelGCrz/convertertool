// Worker que codifica RGBA (alfa premultiplicado) a KTX2 con Basis Universal: UASTC + Zstd, sRGB, sin mipmaps.
import basisSource from '@/vendor/basis/basis_encoder.js?raw';
import type { BasisFactory, BasisModule } from '@/vendor/basis/basis';
import type { FromWorker, ToWorker } from './messages';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
  postMessage(msg: FromWorker, transfer?: Transferable[]): void;
};

// basis_encoder.js es un script clásico que define la variable global BASIS. Se evalúa aquí
// en lugar de importScripts() porque Vite sirve los workers como módulos.
const createBasis = new Function(`${basisSource}\n;return BASIS;`)() as BasisFactory;

let modulePromise: Promise<BasisModule> | null = null;

function init(wasmBinary: ArrayBuffer): Promise<BasisModule> {
  modulePromise ??= createBasis({ wasmBinary }).then((m) => {
    m.initializeBasis();
    return m;
  });
  return modulePromise;
}

function encode(m: BasisModule, rgba: ArrayBuffer, width: number, height: number): Uint8Array<ArrayBuffer> {
  const enc = new m.BasisEncoder();
  try {
    enc.setCreateKTX2File(true);
    enc.setTexType(0); // 2D
    enc.setUASTC(true);
    enc.setKTX2UASTCSupercompression(true); // Zstd
    enc.setRDOUASTC(true);
    enc.setRDOUASTCQualityScalar(1.0);
    enc.setPackUASTCFlags(2);
    enc.setKTX2AndBasisSRGBTransferFunc(true);
    enc.setPerceptual(true);
    enc.setMipGen(false);
    if (enc.setSliceSourceImage(0, new Uint8Array(rgba), width, height, 0) === false) {
      throw new Error('El codificador no aceptó la imagen.');
    }
    let cap = width * height * 4 + 65536;
    for (let i = 0; i < 2; i++, cap *= 2) {
      const out = new Uint8Array(cap);
      const size = enc.encode(out);
      if (size) return out.slice(0, size);
    }
    throw new Error('No se pudo codificar la imagen.');
  } finally {
    enc.delete();
  }
}

scope.onmessage = async (e) => {
  const msg = e.data;
  try {
    if (msg.type === 'init') {
      await init(msg.wasm);
      scope.postMessage({ type: 'ready' });
    } else if (msg.type === 'encode') {
      if (!modulePromise) throw new Error('El codificador no está iniciado.');
      const ktx2 = encode(await modulePromise, msg.rgba, msg.width, msg.height);
      scope.postMessage({ type: 'done', id: msg.id, ktx2: ktx2.buffer }, [ktx2.buffer]);
    }
  } catch (err) {
    const id = msg.type === 'encode' ? msg.id : undefined;
    scope.postMessage({ type: 'error', id, message: err instanceof Error ? err.message : String(err) });
  }
};
