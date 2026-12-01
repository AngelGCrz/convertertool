// Tipos mínimos del encoder de Basis Universal (build de Emscripten, basis_encoder.js).
// Solo se declara lo que se usa.

export interface BasisEncoder {
  setCreateKTX2File(v: boolean): void;
  setTexType(v: number): void;
  setUASTC(v: boolean): void;
  setKTX2UASTCSupercompression(v: boolean): void;
  setRDOUASTC(v: boolean): void;
  setRDOUASTCQualityScalar(v: number): void;
  setPackUASTCFlags(v: number): void;
  /** ETC1S: calidad 1–255 */
  setQualityLevel(v: number): void;
  /** ETC1S: esfuerzo 0–6 */
  setETC1SCompressionLevel(v: number): void;
  setKTX2AndBasisSRGBTransferFunc(v: boolean): void;
  setPerceptual(v: boolean): void;
  setMipGen(v: boolean): void;
  /** El último parámetro indica si la imagen es PNG (true) o píxeles RGBA (false/0). */
  setSliceSourceImage(slice: number, data: Uint8Array, width: number, height: number, isPng: boolean | number): boolean;
  /** Escribe el archivo en `out` y devuelve los bytes escritos, o 0 si falla o no cabe. */
  encode(out: Uint8Array): number;
  delete(): void;
}

export interface BasisModule {
  initializeBasis(): void;
  BasisEncoder: new () => BasisEncoder;
}

export type BasisFactory = (opts: { wasmBinary: ArrayBuffer }) => Promise<BasisModule>;
