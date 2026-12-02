// Prepara una animación del conversor para el visor: original sola, o original y KTX2 lado a lado.
import { fmtMB } from '@/shared/format';
import { skeletonEntry } from '@/shared/spine/skeleton';
import { spineViewerData } from '@/shared/spine/viewerData';
import { spineSide } from '@/shared/viewer/sources';
import type { ViewerInput } from '@/shared/viewer/types';
import { outputAtlas } from './prepare';
import type { AlphaMode } from './settings';
import { summarize } from './stats';
import type { SpineAnim } from './types';

/** Motivo por el que no se puede abrir el visor, o null si se puede. */
export function previewBlocker(anim: SpineAnim): string | null {
  if (!skeletonEntry(anim)) return 'Falta el .json o .skel de la animación';
  if (anim.pages.some((p) => !p.file)) return 'Faltan imágenes del atlas';
  if (anim.pages.some((p) => p.status === 'bad' && !p.out)) return 'Hay imágenes que no se pueden leer';
  return null;
}

/** @param alpha Transparency handling con que se convirtió (decide el "pma" del .atlas de la versión KTX2) */
export async function buildViewerInput(anim: SpineAnim, alpha: AlphaMode | null): Promise<ViewerInput> {
  const data = await spineViewerData(anim);
  const sides = [spineSide('Original', `${fmtMB(anim.pages.reduce((n, p) => n + p.w * p.h * 4, 0))} en GPU`, data)];
  if (anim.pages.some((p) => p.status === 'converted' && p.out)) {
    const pages = new Map(data.pages);
    for (const p of anim.pages) {
      // Las páginas convertidas llevan el "pma" que se escribe en el .atlas de salida
      const pma = alpha === 'discard' ? anim.pma : alpha === 'premultiply';
      if (p.status === 'converted' && p.out) pages.set(p.name, { kind: 'ktx2', data: new Blob([p.out]), pma });
    }
    const atlasText = alpha ? outputAtlas(anim, alpha, false) : data.atlasText;
    sides.push(spineSide('KTX2', `${fmtMB(summarize([anim]).memAfter)} en GPU`, { ...data, atlasText, pages }));
  }
  return { title: anim.name, meta: `Spine ${data.version}`, sides };
}
