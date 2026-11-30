// Decide qué hay en lo cargado: animaciones de Spine, secuencias de fotogramas o imágenes sueltas.
import type { FileEntry } from '@/shared/files';
import { basename, dirname, joinPath } from '@/shared/paths';
import type { SpineAnim } from '@/shared/spine/types';

export const IMAGE_RE = /\.(png|webp|ktx2)$/i;

export interface Sequence {
  name: string;
  dir: string;
  ext: string;
  /** Fotogramas en orden numérico */
  frames: FileEntry[];
}

export interface Classified {
  sequences: Sequence[];
  images: FileEntry[];
}

/**
 * Las imágenes que no son páginas de un .atlas se agrupan por carpeta, extensión y nombre sin el número
 * final ("explosion_001.png", "explosion_002.png"…). Un grupo de 2 o más es una secuencia; el resto, imágenes sueltas.
 * `usedPaths`: imágenes que ya pertenecen a otra cosa (p. ej. a un spritesheet) y no se cuentan.
 */
export function classifyImages(entries: FileEntry[], anims: SpineAnim[], usedPaths: Iterable<string> = []): Classified {
  const used = new Set<string>([...usedPaths].map((p) => p.toLowerCase()));
  for (const a of anims) for (const p of a.pages) used.add(joinPath(a.dir, p.name).toLowerCase());

  const groups = new Map<string, { name: string; dir: string; ext: string; items: { n: number; e: FileEntry }[] }>();
  const images: FileEntry[] = [];
  for (const e of entries) {
    if (!IMAGE_RE.test(e.path) || used.has(e.path.toLowerCase())) continue;
    const file = basename(e.path);
    const dot = file.lastIndexOf('.');
    const stem = file.slice(0, dot);
    const ext = file.slice(dot + 1).toLowerCase();
    const m = /^(.*?)(\d+)$/.exec(stem);
    if (!m) {
      images.push(e);
      continue;
    }
    const dir = dirname(e.path);
    const prefix = m[1]!;
    const key = `${dir.toLowerCase()}|${prefix.toLowerCase()}|${ext}`;
    let g = groups.get(key);
    if (!g) {
      const name = prefix.replace(/[\s_\-.]+$/, '') || basename(dir) || 'secuencia';
      g = { name, dir, ext, items: [] };
      groups.set(key, g);
    }
    g.items.push({ n: Number(m[2]), e });
  }

  const sequences: Sequence[] = [];
  for (const g of groups.values()) {
    if (g.items.length < 2) {
      images.push(g.items[0]!.e);
      continue;
    }
    g.items.sort((a, b) => a.n - b.n || a.e.path.localeCompare(b.e.path));
    sequences.push({ name: g.name, dir: g.dir, ext: g.ext, frames: g.items.map((i) => i.e) });
  }
  sequences.sort((a, b) => joinPath(a.dir, a.name).localeCompare(joinPath(b.dir, b.name)));
  images.sort((a, b) => a.path.localeCompare(b.path));
  return { sequences, images };
}
