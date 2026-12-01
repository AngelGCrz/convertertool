import type { FileEntry } from '@/shared/files';
import { basename, dirname, joinPath, stripExt } from '@/shared/paths';
import type { AtlasPage, SpineAnim } from './types';

export const isAtlasPath = (path: string): boolean => /\.atlas(\.txt)?$/i.test(path);

const PAGE_LINE = /^([^:]+)\.(webp|png|ktx2)$/i;

/**
 * Interpreta un .atlas de Spine: encuentra sus páginas, las enlaza con los archivos cargados
 * y recoge los .json/.skel de la misma carpeta.
 */
export function parseAtlas(atlas: FileEntry, text: string, entries: FileEntry[]): SpineAnim {
  const byPath = new Map(entries.map((e) => [e.path.toLowerCase(), e]));
  const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
  const dir = dirname(atlas.path);
  const anim: SpineAnim = {
    atlasPath: atlas.path,
    dir,
    name: stripExt(basename(atlas.path).replace(/\.txt$/i, '')),
    text,
    pma: lines.some((l) => /^pma:\s*true/i.test(l)),
    pages: [],
    extras: [],
  };

  for (const line of lines) {
    const pageName = line.trim();
    const m = PAGE_LINE.exec(pageName);
    if (!m || line.includes(':')) continue;
    const page: AtlasPage = {
      name: pageName,
      base: m[1]!,
      ext: m[2]!.toLowerCase() as AtlasPage['ext'],
      file: null,
      w: 0,
      h: 0,
      status: 'ready',
      note: '',
      target: null,
      out: null,
      thumb: null,
    };
    const hit = byPath.get(joinPath(dir, pageName).toLowerCase());
    if (hit) page.file = hit.file;
    if (page.ext === 'ktx2') {
      page.status = 'skip';
      page.note = hit ? 'Ya es KTX2' : 'Ya es KTX2 · no está en la carpeta';
    } else if (!hit) {
      page.status = 'missing';
      page.note = 'Falta la imagen';
    }
    anim.pages.push(page);
  }

  // Los .json/.skel de la misma carpeta se copian tal cual
  const pageFiles = new Set(anim.pages.map((p) => joinPath(dir, p.name).toLowerCase()));
  for (const e of entries) {
    if (dirname(e.path) !== dir || e === atlas || pageFiles.has(e.path.toLowerCase())) continue;
    if (/\.(json|skel)$/i.test(e.path)) anim.extras.push(e);
  }
  return anim;
}

/**
 * Cambia los nombres de página del .atlas respetando los saltos de línea originales.
 * `pma` fija el "pma:" de cada página (por su nombre original): true lo escribe, false lo quita.
 */
export function rewriteAtlas(text: string, renamed: Map<string, string>, pma: Map<string, boolean> = new Map()): string {
  const lines = text.split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const cr = l.endsWith('\r') ? '\r' : '';
    const clean = (cr ? l.slice(0, -1) : l).trim();
    const next = renamed.get(clean);
    out.push(next !== undefined ? next + cr : l);

    const want = PAGE_LINE.test(clean) && !l.includes(':') ? pma.get(clean) : undefined;
    if (want === undefined) continue;
    // Campos de la página: líneas sin sangría con ":" justo debajo del nombre
    while (i + 1 < lines.length && /^[^\s][^:]*:/.test(lines[i + 1]!)) {
      const f = lines[++i]!;
      if (!/^pma\s*:/i.test(f)) out.push(f);
    }
    if (want) out.push(`pma: true${cr}`);
  }
  return out.join('\n');
}
