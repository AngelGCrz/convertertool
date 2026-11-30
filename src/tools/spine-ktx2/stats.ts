import { targetSize } from './sizing';
import type { AtlasPage, SpineAnim } from './types';

/** Recalcula qué páginas se convierten y a qué tamaño según el máximo elegido. */
export function applyMaxSize(anims: SpineAnim[], max: number): void {
  for (const anim of anims) {
    for (const p of anim.pages) {
      if (p.status !== 'ready' && p.status !== 'keep') continue;
      const t = targetSize(p.w, p.h, max);
      p.target = t;
      p.status = t ? 'ready' : 'keep';
      p.note = t ? '' : 'Se queda igual: medidas no válidas para KTX2';
    }
  }
}

export interface Summary {
  /** Bytes en GPU sin comprimir (RGBA8) */
  memBefore: number;
  /** Bytes en GPU tras convertir (UASTC = 1 byte/píxel; lo que no se convierte sigue en RGBA8) */
  memAfter: number;
  toConvert: number;
  converted: number;
  kept: number;
  problems: number;
}

const uastcBytes = (p: AtlasPage) => (p.target ? p.target.w * p.target.h : p.w * p.h * 4);

export function summarize(anims: SpineAnim[]): Summary {
  const s: Summary = { memBefore: 0, memAfter: 0, toConvert: 0, converted: 0, kept: 0, problems: 0 };
  for (const anim of anims) {
    for (const p of anim.pages) {
      if (p.w) s.memBefore += p.w * p.h * 4;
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
