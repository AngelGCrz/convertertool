// Prepara una animación de Spine (su .atlas ya interpretado) para el visor.
import type { SpineData } from '@/shared/viewer/sources';
import type { ViewerPage } from '@/shared/viewer/types';
import { readSkeletonVersion, toSupportedVersion } from '@/shared/viewer/version';
import type { SkeletonInfo } from './blend';
import { skeletonEntry } from './skeleton';
import type { SpineAnim } from './types';

/** Motivo por el que no se puede reproducir, o null si se puede. */
export function spineProblem(anim: SpineAnim): string | null {
  if (!skeletonEntry(anim)) return 'Falta el .json o .skel de la animación';
  const missing = anim.pages.find((p) => !p.file);
  if (missing) return `Falta la imagen ${missing.name}`;
  return null;
}

/** Modos de mezcla y capas de pantalla, o null si el esqueleto no se puede leer. Descarga Spine al usarse. */
export async function spineInfo(anim: SpineAnim): Promise<SkeletonInfo | null> {
  const entry = skeletonEntry(anim);
  if (!entry) return null;
  try {
    const isJson = /\.json$/i.test(entry.path);
    const skeleton = new Uint8Array(await entry.file.arrayBuffer());
    const version = toSupportedVersion(readSkeletonVersion(skeleton, isJson));
    if (!version) return null;
    const { inspectSkeleton } = await import('@/shared/viewer/runtimes');
    return inspectSkeleton(version, { atlasText: anim.text, skeleton, isJson });
  } catch {
    return null;
  }
}

/** Lee el esqueleto, comprueba la versión de Spine y reúne las imágenes de las páginas. */
export async function spineViewerData(anim: SpineAnim): Promise<SpineData> {
  const entry = skeletonEntry(anim);
  if (!entry) throw new Error('Falta el .json o .skel de la animación.');
  const isJson = /\.json$/i.test(entry.path);
  const skeleton = new Uint8Array(await entry.file.arrayBuffer());
  const full = readSkeletonVersion(skeleton, isJson);
  const version = toSupportedVersion(full);
  if (!version) {
    throw new Error(
      full
        ? `Esta animación es de Spine ${full}. El visor funciona con Spine 4.2 y 4.3.`
        : 'No se pudo leer la versión de Spine del esqueleto.',
    );
  }
  const pages = new Map<string, ViewerPage>();
  for (const p of anim.pages) {
    if (p.file) pages.set(p.name, { kind: p.ext === 'ktx2' ? 'ktx2' : 'image', data: p.file });
  }
  return { version, atlasText: anim.text, pma: anim.pma, pages, skeleton, isJson };
}
