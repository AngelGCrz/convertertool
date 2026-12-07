// Qué modos de mezcla usa un esqueleto de Spine y qué slots son "capas de pantalla": un rectángulo de color
// estirado para cubrir todo (p. ej. un negro que oscurece el juego). En el juego tapan la escena; en el visor,
// sin nada debajo, parecen un fondo negro o blanco.

export type BlendName = 'normal' | 'additive' | 'multiply' | 'screen';

/** Mismo orden que el enum BlendMode de Spine (0 Normal, 1 Additive, 2 Multiply, 3 Screen) */
export const BLEND_BY_INDEX: BlendName[] = ['normal', 'additive', 'multiply', 'screen'];

export const BLEND_LABEL: Record<BlendName, string> = {
  normal: 'Normal',
  additive: 'Additive',
  multiply: 'Multiply',
  screen: 'Screen',
};

/** Una imagen del atlas y los modos de mezcla de los slots que la dibujan. */
export interface RegionUse {
  page: string;
  name: string;
  /** Rectángulo en la página, en fracciones de su ancho y alto (sirve aunque la página se reduzca) */
  u: number;
  v: number;
  u2: number;
  v2: number;
  blends: BlendName[];
}

export interface SkeletonInfo {
  /** Slots que usan cada modo */
  blends: Record<BlendName, string[]>;
  /** Slots que son capas de pantalla */
  layers: string[];
  /** Imágenes del atlas que usa el esqueleto, con sus modos de mezcla */
  regions: RegionUse[];
  /** Slots Normal, Additive o Screen que en algún momento son semitransparentes (en KTX2 se ven más tenues) */
  faded: string[];
}

/** Medidas de un attachment: su imagen en el atlas y lo que ocupa dibujado (unidades del esqueleto). */
export interface AttachmentSize {
  slot: string;
  blend: BlendName;
  regionW: number;
  regionH: number;
  drawnW: number;
  drawnH: number;
}

/** Tamaño mínimo dibujado y cuántas veces más grande que su imagen tiene que ser una capa de pantalla. */
const LAYER_MIN_SIZE = 1000;
const LAYER_MIN_STRETCH = 8;

/**
 * Una imagen pequeña estirada hasta cubrir mucho más de lo que mide: un relleno de color. Con el arte normal
 * no pasa (aun con "scale" 0,25 en el .atlas, una imagen se dibuja como mucho 4 veces más grande).
 * Additive no cuenta: solo suma luz, no tapa (los brillos y partículas también se estiran así).
 */
export function isStretchedFill(a: AttachmentSize): boolean {
  if (a.blend === 'additive' || a.regionW <= 0 || a.regionH <= 0) return false;
  return (
    a.drawnW >= LAYER_MIN_SIZE &&
    a.drawnH >= LAYER_MIN_SIZE &&
    a.drawnW / a.regionW >= LAYER_MIN_STRETCH &&
    a.drawnH / a.regionH >= LAYER_MIN_STRETCH
  );
}

/** Slots con capas de pantalla: rellenos estirados al menos tan grandes como todo lo demás. */
export function screenLayers(all: AttachmentSize[]): string[] {
  const fills = all.filter(isStretchedFill);
  const rest = all.filter((a) => !fills.includes(a));
  const maxW = Math.max(0, ...rest.map((a) => a.drawnW));
  const maxH = Math.max(0, ...rest.map((a) => a.drawnH));
  return [...new Set(fills.filter((a) => a.drawnW >= maxW && a.drawnH >= maxH).map((a) => a.slot))];
}

/** "Normal (2) · Additive (5)": solo los modos que se usan */
export function blendSummary(info: SkeletonInfo): string {
  return (Object.keys(BLEND_LABEL) as BlendName[])
    .filter((b) => info.blends[b].length)
    .map((b) => `${BLEND_LABEL[b]} (${info.blends[b].length})`)
    .join(' · ');
}

/** Texto corto para las capas de pantalla, o '' si no hay */
export function layersNote(info: SkeletonInfo): string {
  if (!info.layers.length) return '';
  const names = info.layers.map((n) => `«${n}»`).join(', ');
  const one = info.layers.length === 1;
  return `${names}: ${one ? 'capa que cubre' : 'capas que cubren'} toda la pantalla. En el juego ${one ? 'tapa' : 'tapan'} la escena; aquí no hay nada debajo.`;
}
