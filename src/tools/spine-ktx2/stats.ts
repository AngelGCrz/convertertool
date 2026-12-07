import { MEM_LIMIT } from '@/shared/memory';
import { targetSize } from './sizing';
import type { AtlasPage, SpineAnim } from './types';

/** Recalcula qué páginas se convierten y a qué tamaño según el Max size elegido (null = aún sin elegir). */
export function applyMaxSize(anims: SpineAnim[], maxW: number | null, maxH: number | null): void {
  for (const anim of anims) {
    for (const p of anim.pages) {
      if (p.status !== 'ready' && p.status !== 'keep') continue;
      if (maxW === null || maxH === null) {
        p.target = null;
        p.status = 'ready';
        p.note = '';
        continue;
      }
      const t = targetSize(p.w, p.h, maxW, maxH);
      p.target = t;
      p.status = t ? 'ready' : 'keep';
      p.note = t ? '' : 'Se queda igual: medidas no válidas para KTX2';
    }
  }
}

export interface Summary {
  /** Bytes en GPU sin comprimir (RGBA8) */
  memBefore: number;
  /** Bytes en GPU tras convertir (UASTC y ETC1S = 1 byte/píxel una vez transcodificado; lo que no se convierte sigue en RGBA8). Sin Max size, sin reducir. */
  memAfter: number;
  /** Bytes en GPU tal como está ahora: lo convertido cuenta como KTX2 y el resto como RGBA8 */
  memNow: number;
  toConvert: number;
  converted: number;
  kept: number;
  problems: number;
}

const uastcBytes = (p: AtlasPage) => (p.target ? p.target.w * p.target.h : p.w * p.h);

/** Memoria en GPU (RGBA8) a partir de la cual una animación debe pasarse a KTX2 (el mismo que usa el Visualizador) */
export { MEM_LIMIT };

/**
 * Estado de memoria de una animación que supera MEM_LIMIT:
 * - convert: al convertir baja del límite
 * - still: aun convertida sigue por encima (imágenes que no se pueden convertir, o Max size demasiado grande)
 * - done: ya convertida y por debajo del límite
 */
export type MemState = 'convert' | 'still' | 'done';

export interface MemWarning {
  state: MemState;
  /** Bytes en memoria sin convertir */
  before: number;
  /** Bytes en memoria tras convertir (estimado si aún no se ha convertido) */
  after: number;
  /** Imágenes que no se pueden convertir: medidas no válidas para KTX2 */
  stuck: { name: string; w: number; h: number }[];
  /** Imágenes que faltan o dan error */
  broken: string[];
  /** Hay imágenes que sí se convierten (bajar el Max size ayudaría) */
  canShrink: boolean;
}

/** Bytes en GPU de una animación sin convertir (RGBA8). No cambia al convertir: sirve para ordenar y filtrar. */
export const memBefore = (anim: SpineAnim): number => anim.pages.reduce((n, p) => n + (p.w ? p.w * p.h * 4 : 0), 0);

export const overLimit = (anim: SpineAnim): boolean => memBefore(anim) > MEM_LIMIT;

/**
 * Animaciones que superan MEM_LIMIT primero (de mayor a menor memoria); el resto, en el orden de la carpeta.
 * Con `onlyOver`, solo las que lo superan.
 */
export function sortByMemory(anims: SpineAnim[], onlyOver: boolean): SpineAnim[] {
  const over = anims.filter(overLimit).sort((a, b) => memBefore(b) - memBefore(a));
  return onlyOver ? over : [...over, ...anims.filter((a) => !overLimit(a))];
}

/** Aviso de memoria de una animación: null si no supera MEM_LIMIT (o si ya eran KTX2 y no hay nada que hacer). */
export function memWarning(anim: SpineAnim): MemWarning | null {
  const s = summarize([anim]);
  if (s.memBefore <= MEM_LIMIT) return null;
  if (anim.pages.every((p) => p.status === 'skip')) return null;
  const stuck = anim.pages.filter((p) => p.status === 'keep').map((p) => ({ name: p.name, w: p.w, h: p.h }));
  const broken = anim.pages.filter((p) => p.status === 'missing' || p.status === 'bad').map((p) => p.name);
  const canShrink = anim.pages.some((p) => p.status === 'ready' || p.status === 'converted' || p.status === 'working');
  const pending = anim.pages.some((p) => p.status === 'ready' || p.status === 'working');
  const state: MemState = s.memAfter > MEM_LIMIT ? 'still' : pending ? 'convert' : 'done';
  return { state, before: s.memBefore, after: s.memAfter, stuck, broken, canShrink };
}

export function summarize(anims: SpineAnim[]): Summary {
  const s: Summary = { memBefore: 0, memAfter: 0, memNow: 0, toConvert: 0, converted: 0, kept: 0, problems: 0 };
  for (const anim of anims) {
    for (const p of anim.pages) {
      if (p.w) s.memBefore += p.w * p.h * 4;
      if (p.status === 'converted') s.memNow += uastcBytes(p);
      else if (p.w) s.memNow += p.w * p.h * 4;
      switch (p.status) {
        case 'converted':
          s.converted++;
          s.memAfter += uastcBytes(p);
          break;
        case 'working':
          s.memAfter += uastcBytes(p);
          break;
        case 'ready':
          s.toConvert++;
          s.memAfter += uastcBytes(p);
          break;
        case 'keep':
          s.kept++;
          s.memAfter += p.w * p.h * 4;
          break;
        case 'missing':
        case 'bad':
          s.problems++;
          s.memAfter += p.w * p.h * 4;
          break;
        case 'skip':
          break;
      }
    }
  }
  return s;
}
