import type { FileEntry } from '@/shared/files';
import { basename, stripExt } from '@/shared/paths';
import type { SpineAnim } from './types';

/** El .json o .skel del esqueleto: el que se llama como el .atlas, o el único que haya. */
export function skeletonEntry(anim: SpineAnim): FileEntry | null {
  const candidates = anim.extras.filter((e) => /\.(json|skel)$/i.test(e.path));
  const same = candidates.find((e) => stripExt(basename(e.path)).toLowerCase() === anim.name.toLowerCase());
  return same ?? (candidates.length === 1 ? candidates[0]! : (candidates[0] ?? null));
}
