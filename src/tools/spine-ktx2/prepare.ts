// Prepara los píxeles de una página para el encoder según "Transparency handling", y el .atlas de salida.
import { bleedTransparent, clearTransparent, discardAlpha, halve, halveStraight, premultiply, unpremultiply, type RGBAImage } from '@/shared/image';
import { rewriteAtlas } from '@/shared/spine/atlas';
import type { AlphaMode } from './settings';
import type { Size, SpineAnim } from './types';

export interface Prepared extends RGBAImage {
  /** Aviso para mostrar junto a la página */
  note: string;
}

/**
 * @param img RGBA tal como viene del archivo
 * @param srcPma el .atlas original dice "pma: true" (el archivo ya está premultiplicado)
 */
export function preparePixels(img: RGBAImage, srcPma: boolean, target: Size, mode: AlphaMode): Prepared {
  let { w, h, px } = img;
  let note = '';
  if (mode === 'premultiply') {
    if (!srcPma) premultiply(px);
    while (w > target.w) {
      px = halve(px, w, h);
      w /= 2;
      h /= 2;
    }
    return { w, h, px, note };
  }

  // El resto de modos trabajan con alfa sin premultiplicar
  if (srcPma) unpremultiply(px);
  while (w > target.w) {
    px = halveStraight(px, w, h);
    w /= 2;
    h /= 2;
  }
  if (mode === 'clear') clearTransparent(px);
  else if (mode === 'bleed') bleedTransparent(px, w, h);
  else if (mode === 'discard' && discardAlpha(px)) note = 'Tenía transparencia: se ha quitado (Discard alpha channel)';
  return { w, h, px, note };
}

/**
 * .atlas para las páginas convertidas: con `rename`, cambia su nombre a .ktx2; y ajusta su "pma"
 * (Premultiply alpha → true; Keep/Clear/Reduce → sin pma; Discard → se deja como estaba, la imagen es opaca).
 */
export function outputAtlas(anim: SpineAnim, mode: AlphaMode, rename: boolean): string {
  const converted = anim.pages.filter((p) => p.status === 'converted');
  const renamed = new Map(rename ? converted.map((p) => [p.name, `${p.base}.ktx2`]) : []);
  const pma = new Map(mode === 'discard' ? [] : converted.map((p) => [p.name, mode === 'premultiply']));
  return rewriteAtlas(anim.text, renamed, pma);
}
