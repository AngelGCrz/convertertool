// Opciones de "Texture" (al estilo de TexturePacker). Ninguna tiene valor por defecto: las elige el usuario.

export type TextureFormat = 'ktx2';
export type PixelFormat = 'basisu-uastc' | 'basisu-etc1s';
export type AlphaMode = 'keep' | 'clear' | 'bleed' | 'premultiply' | 'discard';

export interface TextureSettings {
  /** Max size: ancho y alto máximos en px */
  maxWidth: number | null;
  maxHeight: number | null;
  textureFormat: TextureFormat | null;
  pixelFormat: PixelFormat | null;
  /** Basis quality, 0–100 */
  quality: number | null;
  alpha: AlphaMode | null;
}

export type CompleteSettings = { [K in keyof TextureSettings]: NonNullable<TextureSettings[K]> };

export const emptySettings = (): TextureSettings => ({
  maxWidth: null,
  maxHeight: null,
  textureFormat: null,
  pixelFormat: null,
  quality: null,
  alpha: null,
});

/** Medidas de Max size, como en TexturePacker */
export const MAX_SIZES = [32, 64, 128, 256, 512, 1024, 2048, 4096, 8192] as const;

interface Choice<T> {
  value: T;
  label: string;
  hint: string;
  /** Aviso que se muestra al elegirla (no impide usarla) */
  warn?: string;
}

export const TEXTURE_FORMATS: Choice<TextureFormat>[] = [{ value: 'ktx2', label: 'KTX2 (.ktx2)', hint: 'Contenedor Khronos KTX 2.0.' }];

export const PIXEL_FORMATS: Choice<PixelFormat>[] = [
  {
    value: 'basisu-uastc',
    label: 'BASISU / UASTC',
    hint: 'Basis Universal UASTC + Zstd. Alta calidad; archivo más grande. 1 byte por píxel en GPU.',
  },
  {
    value: 'basisu-etc1s',
    label: 'BASISU / ETC1S',
    hint: 'Basis Universal ETC1S (BasisLZ). Archivo mucho más pequeño; menos calidad en degradados y bordes suaves. 1 byte por píxel en GPU.',
  },
];

// El juego carga los KTX2 con pixi.js/ktx2 + un arreglo que respeta "pma: true" del .atlas. Con alfa sin
// premultiplicar, pixi mezcla con los modos "-npm" y aplica dos veces la transparencia de los slots (brillos
// más oscuros) y los slots "multiply" muestran el recuadro de la región. Medido con sym_1_megasym: 7–11 % de
// píxeles muy distintos sin premultiplicar frente a 0,14 % con Premultiply alpha.
const STRAIGHT_WARN =
  'Con KTX2 sin premultiplicar, los brillos y slots con transparencia se ven más oscuros, y los slots en modo Multiply pueden mostrar un recuadro. Se recomienda Premultiply alpha. Revisa el resultado con Comparar.';

export const ALPHA_MODES: Choice<AlphaMode>[] = [
  { value: 'keep', label: 'Keep transparent pixels', hint: 'No toca los píxeles: alfa sin premultiplicar.', warn: STRAIGHT_WARN },
  { value: 'clear', label: 'Clear transparent pixels', hint: 'Pone a negro el color de los píxeles totalmente transparentes. Comprime mejor.', warn: STRAIGHT_WARN },
  {
    value: 'bleed',
    label: 'Reduce border artifacts',
    hint: 'Rellena los píxeles transparentes con el color del borde más cercano para evitar halos al filtrar o reducir.',
    warn: STRAIGHT_WARN,
  },
  {
    value: 'premultiply',
    label: 'Premultiply alpha',
    hint: 'Multiplica el color por el alfa y marca "pma: true" en el .atlas. Recomendado: conserva colores, transparencias y brillos como el original.',
  },
  {
    value: 'discard',
    label: 'Discard alpha channel',
    hint: 'Quita la transparencia: la imagen queda totalmente opaca. Para fondos y piezas sin transparencia.',
  },
];

const FIELD_NAMES: Record<keyof TextureSettings, string> = {
  maxWidth: 'Max size (ancho)',
  maxHeight: 'Max size (alto)',
  textureFormat: 'Texture format',
  pixelFormat: 'Pixel format',
  quality: 'Basis quality',
  alpha: 'Transparency handling',
};

/** Nombres de las opciones que faltan por elegir. */
export function missingSettings(s: TextureSettings): string[] {
  return (Object.keys(FIELD_NAMES) as (keyof TextureSettings)[]).filter((k) => s[k] === null).map((k) => FIELD_NAMES[k]);
}

export function isComplete(s: TextureSettings): s is CompleteSettings {
  return missingSettings(s).length === 0;
}

export interface UastcParams {
  /** Optimización RDO: archivo más pequeño tras Zstd a cambio de calidad */
  rdo: boolean;
  /** Lambda del RDO (más alto = más pérdida) */
  lambda: number;
  /** Nivel de empaquetado UASTC 0–4 (más alto = mejor y más lento) */
  packLevel: number;
}

/**
 * Basis quality → parámetros de UASTC.
 * 100: sin RDO (máxima calidad). El nivel 4 de empaquetado no se usa: medido en 1024×1024, 8 veces más lento
 * que el 3 para +0,06 dB de PSNR. 99…0: RDO con lambda de 0,25 a 10 (escala exponencial, rango que recomienda Basis).
 */
export function uastcParams(quality: number): UastcParams {
  const q = Math.min(100, Math.max(0, Math.round(quality)));
  const packLevel = q >= 75 ? 3 : 2;
  if (q === 100) return { rdo: false, lambda: 0, packLevel };
  const lambda = Math.round(0.25 * 40 ** ((99 - q) / 99) * 100) / 100;
  return { rdo: true, lambda, packLevel };
}

export interface Etc1sParams {
  /** Calidad de ETC1S 1–255 */
  qualityLevel: number;
  /** Esfuerzo del compresor 0–6 (más alto = mejor y más lento) */
  compressionLevel: number;
}

/** Basis quality → parámetros de ETC1S: 0…100 se reparte en el nivel de calidad 1…255. */
export function etc1sParams(quality: number): Etc1sParams {
  const q = Math.min(100, Math.max(0, Math.round(quality)));
  return { qualityLevel: Math.round(1 + (q * 254) / 100), compressionLevel: q >= 75 ? 3 : 2 };
}

/** Lo que necesita el worker para codificar. */
export type EncodeParams = ({ format: 'uastc' } & UastcParams) | ({ format: 'etc1s' } & Etc1sParams);

export function encodeParams(pixelFormat: PixelFormat, quality: number): EncodeParams {
  return pixelFormat === 'basisu-etc1s' ? { format: 'etc1s', ...etc1sParams(quality) } : { format: 'uastc', ...uastcParams(quality) };
}

/** Texto bajo la barra de calidad (según el Pixel format elegido). */
export function qualityHint(pixelFormat: PixelFormat | null, quality: number): string {
  if (!pixelFormat) return 'Elige el Pixel format para ver qué significa este valor.';
  const p = encodeParams(pixelFormat, quality);
  if (p.format === 'etc1s') return `ETC1S calidad ${p.qualityLevel}/255 · esfuerzo ${p.compressionLevel}`;
  return p.rdo ? `RDO λ ${p.lambda.toFixed(2)} · empaquetado nivel ${p.packLevel}` : `Sin RDO · empaquetado nivel ${p.packLevel} (máxima calidad)`;
}
