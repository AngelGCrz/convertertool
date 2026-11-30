import type { Size } from './types';

/**
 * Tamaño final: se divide entre 2 hasta caber en `max`.
 * Devuelve null si no se puede (medidas impares al reducir, o resultado no múltiplo de 4,
 * que es lo que exigen los bloques 4×4 de UASTC).
 */
export function targetSize(w: number, h: number, max: number): Size | null {
  let nw = w;
  let nh = h;
  while (nw > max || nh > max) {
    if (nw % 2 || nh % 2) return null;
    nw /= 2;
    nh /= 2;
  }
  if (nw % 4 || nh % 4) return null;
  return { w: nw, h: nh };
}
