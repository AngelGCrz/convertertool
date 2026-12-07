// Prepara los píxeles de una página para el encoder según "Transparency handling", y el .atlas de salida.
import { bleedTransparent, clearTransparent, discardAlpha, halve, halveStraight, premultiply, unpremultiply, type RGBAImage } from '@/shared/image';
import { rewriteAtlas } from '@/shared/spine/atlas';
import type { BlendName, RegionUse } from '@/shared/spine/blend';
import { gameApplies, type AlphaMode } from './settings';
import type { Size, SpineAnim } from './types';

export interface Prepared extends RGBAImage {
  /** Aviso para mostrar junto a la página */
  note: string;
}

/** Modos que pixi.js dibuja bien en KTX2 solo con alfa premultiplicado (los demás, sin premultiplicar) */
const PREMULTIPLIED_BLENDS: BlendName[] = ['multiply', 'screen'];

export const wantsPremultiplied = (r: RegionUse): boolean => r.blends.some((b) => PREMULTIPLIED_BLENDS.includes(b));
/** La imagen la usan a la vez slots que necesitan alfa premultiplicado y slots que no: no puede quedar bien en los dos */
export const isMixedRegion = (r: RegionUse): boolean => wantsPremultiplied(r) && r.blends.some((b) => !PREMULTIPLIED_BLENDS.includes(b));

/** Margen alrededor de cada imagen que se premultiplica con ella (el filtrado lee los píxeles vecinos) */
const MARGIN = 2;

/**
 * Optimizar para Pixi: premultiplica las imágenes de slots Multiply y Screen (y su margen, sin tocar otras
 * imágenes); el resto queda sin premultiplicar. `px` ya viene sin premultiplicar.
 */
function premultiplyRegions(px: Uint8Array, w: number, h: number, regions: RegionUse[]): void {
  const rect = (r: RegionUse) => [Math.floor(r.u * w), Math.floor(r.v * h), Math.ceil(r.u2 * w), Math.ceil(r.v2 * h)] as const;
  const keep = regions.filter((r) => !wantsPremultiplied(r)).map(rect);
  for (const r of regions.filter(wantsPremultiplied)) {
    const [x0, y0, x1, y1] = rect(r);
    const inside = (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1;
    for (let y = Math.max(0, y0 - MARGIN); y < Math.min(h, y1 + MARGIN); y++) {
      for (let x = Math.max(0, x0 - MARGIN); x < Math.min(w, x1 + MARGIN); x++) {
        // En el margen no se tocan los píxeles de otras imágenes que van sin premultiplicar
        if (!inside(x, y) && keep.some(([a, b, c, d]) => x >= a && x < c && y >= b && y < d)) continue;
        const i = (y * w + x) * 4;
        const a = px[i + 3]! / 255;
        px[i] = Math.round(px[i]! * a);
        px[i + 1] = Math.round(px[i + 1]! * a);
        px[i + 2] = Math.round(px[i + 2]! * a);
      }
    }
  }
}

/**
 * @param img RGBA tal como viene del archivo
 * @param srcPma el .atlas original dice "pma: true" (el archivo ya está premultiplicado)
 * @param forGame Optimizar para Pixi: premultiplicar las imágenes de slots Multiply/Screen (con Keep/Clear/Reduce)
 * @param regions imágenes de esta página y los modos de mezcla que las usan (para forGame)
 */
export function preparePixels(
  img: RGBAImage,
  srcPma: boolean,
  target: Size,
  mode: AlphaMode,
  forGame = false,
  regions: RegionUse[] = [],
): Prepared {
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
  if (forGame && gameApplies(mode)) {
    premultiplyRegions(px, w, h, regions);
    if (regions.some(isMixedRegion)) note = 'Hay imágenes que usan a la vez slots Multiply/Screen y Normal/Additive: no pueden quedar bien en los dos.';
  }
  return { w, h, px, note };
}

/**
 * .atlas para las páginas convertidas: con `rename`, cambia su nombre a .ktx2; y ajusta su "pma"
 * (Premultiply alpha → true; Keep/Clear/Reduce, con o sin Optimizar para Pixi → sin pma; Discard → se deja como estaba, la imagen es opaca).
 */
export function outputAtlas(anim: SpineAnim, mode: AlphaMode, rename: boolean): string {
  const converted = anim.pages.filter((p) => p.status === 'converted');
  const renamed = new Map(rename ? converted.map((p) => [p.name, `${p.base}.ktx2`]) : []);
  const pma = new Map(mode === 'discard' ? [] : converted.map((p) => [p.name, mode === 'premultiply']));
  return rewriteAtlas(anim.text, renamed, pma);
}
