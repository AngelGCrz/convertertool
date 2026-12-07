// Estado del visor: qué se ha cargado y cómo abrir cada cosa.
import { ref } from 'vue';
import { withoutSystemFiles, type FileEntry } from '@/shared/files';
import { errorMessage, fmtMB } from '@/shared/format';
import { readImageSize } from '@/shared/image';
import { memReport, texMem, type MemReport, type TexMem } from '@/shared/memory';
import { basename, dirname, joinPath } from '@/shared/paths';
import { isAtlasPath, parseAtlas } from '@/shared/spine/atlas';
import { skeletonEntry } from '@/shared/spine/skeleton';
import type { SpineAnim } from '@/shared/spine/types';
import { spineProblem, spineViewerData } from '@/shared/spine/viewerData';
import { groupPacks, parseSheetJson, sheetAnimations, sheetName, type SheetJson } from '@/shared/spritesheet';
import { framesSide, spineSide, spritesheetSide } from '@/shared/viewer/sources';
import type { ViewerInput, ViewerPage } from '@/shared/viewer/types';
import { readSkeletonVersion } from '@/shared/viewer/version';
import { classifyImages, IMAGE_RE } from './classify';

export type ItemKind = 'spine' | 'sheet' | 'sequence' | 'image';

export interface ViewItem {
  id: string;
  kind: ItemKind;
  name: string;
  path: string;
  /** Etiqueta corta: "Spine 4.2", "Spritesheet", "Secuencia", "Imagen" */
  badge: string;
  detail: string;
  /** Motivo por el que no se puede abrir, o null */
  problem: string | null;
  /** Memoria en GPU: total, por imagen y sugerencias */
  mem: MemReport;
  open(): Promise<ViewerInput>;
}

const ext = (path: string) => path.slice(path.lastIndexOf('.') + 1).toUpperCase();
const page = (e: FileEntry): ViewerPage => ({ kind: /\.ktx2$/i.test(e.path) ? 'ktx2' : 'image', data: e.file });

async function spineItem(anim: SpineAnim): Promise<ViewItem> {
  const textures: TexMem[] = [];
  for (const p of anim.pages) {
    if (!p.file) continue;
    try {
      const s = await readImageSize(p.file, p.ext === 'ktx2');
      p.w = s.w;
      p.h = s.h;
      textures.push(texMem(p.name, s.w, s.h, p.ext === 'ktx2'));
    } catch {
      /* se avisa al abrir */
    }
  }
  const entry = skeletonEntry(anim);
  let version = '';
  if (entry) version = readSkeletonVersion(new Uint8Array(await entry.file.arrayBuffer()), /\.json$/i.test(entry.path)) ?? '';
  const formats = [...new Set(anim.pages.map((p) => p.ext.toUpperCase()))].join(' + ');
  const n = anim.pages.length;
  const mem = memReport(textures, 'spine');
  return {
    id: `spine:${anim.atlasPath}`,
    kind: 'spine',
    name: anim.name,
    path: anim.atlasPath,
    badge: version ? `Spine ${version.split('.').slice(0, 2).join('.')}` : 'Spine',
    detail: `${n} ${n === 1 ? 'imagen' : 'imágenes'} ${formats}`,
    problem: spineProblem(anim),
    mem,
    async open() {
      const data = await spineViewerData(anim);
      return { title: anim.name, meta: `Spine ${data.version}`, sides: [spineSide(formats, `${fmtMB(mem.bytes)} en GPU`, data)] };
    },
  };
}

interface SheetFile {
  path: string;
  data: SheetJson;
}

/** Imagen de una parte del spritesheet: la que indica "meta.image", o la que se llama como el .json. */
function sheetImage(sheet: SheetFile, byPath: Map<string, FileEntry>): { entry: FileEntry | null; name: string } {
  const dir = dirname(sheet.path);
  if (sheet.data.meta.image) {
    const name = sheet.data.meta.image;
    return { entry: byPath.get(joinPath(dir, name).toLowerCase()) ?? byPath.get(joinPath(dir, basename(name)).toLowerCase()) ?? null, name };
  }
  const base = sheet.path.replace(/\.json$/i, '');
  for (const ext of ['png', 'webp', 'ktx2']) {
    const hit = byPath.get(`${base}.${ext}`.toLowerCase());
    if (hit) return { entry: hit, name: basename(hit.path) };
  }
  return { entry: null, name: `${basename(base)}.png` };
}

async function sheetItem(parts: SheetFile[], byPath: Map<string, FileEntry>, used: Set<string>): Promise<ViewItem> {
  const first = parts[0]!;
  const name = sheetName(first.path);
  const images = parts.map((p) => sheetImage(p, byPath));
  for (const i of images) if (i.entry) used.add(i.entry.path);
  const missing = images.find((i) => !i.entry);

  const textures: TexMem[] = [];
  for (const i of images) {
    if (!i.entry) continue;
    const isKtx2 = /\.ktx2$/i.test(i.entry.path);
    try {
      const s = await readImageSize(i.entry.file, isKtx2);
      textures.push(texMem(basename(i.entry.path), s.w, s.h, isKtx2));
    } catch {
      /* se avisa al abrir */
    }
  }
  const animations = sheetAnimations(parts.map((p) => p.data));
  const frames = new Set(parts.flatMap((p) => Object.keys(p.data.frames))).size;
  const formats = [...new Set(images.map((i) => ext(i.entry?.path ?? i.name)))].join(' + ');
  const n = animations.length;
  const imgs = `${parts.length} ${parts.length === 1 ? 'imagen' : 'imágenes'} ${formats}`;
  const mem = memReport(textures, 'sheet');
  return {
    id: `sheet:${first.path}`,
    kind: 'sheet',
    name,
    path: parts.map((p) => p.path).join(' + '),
    badge: 'Spritesheet',
    detail: `${n} ${n === 1 ? 'animación' : 'animaciones'} · ${frames} fotogramas · ${imgs}`,
    problem: missing ? `Falta la imagen ${missing.name}` : null,
    mem,
    async open() {
      const sheetParts = parts.map((p, i) => ({ data: p.data, image: page(images[i]!.entry!) }));
      return {
        title: name,
        meta: `Spritesheet · ${n} ${n === 1 ? 'animación' : 'animaciones'}`,
        sides: [spritesheetSide(formats, `${fmtMB(mem.bytes)} en GPU`, sheetParts, animations)],
      };
    },
  };
}

async function framesItem(id: string, name: string, path: string, frames: FileEntry[], kind: 'sequence' | 'image'): Promise<ViewItem> {
  const first = frames[0]!;
  let problem: string | null = null;
  // Cada fotograma por separado: en una secuencia no tienen por qué medir lo mismo
  const textures: TexMem[] = [];
  for (const f of frames) {
    try {
      const isKtx2 = /\.ktx2$/i.test(f.path);
      const s = await readImageSize(f.file, isKtx2);
      textures.push(texMem(basename(f.path), s.w, s.h, isKtx2));
    } catch {
      problem = frames.length === 1 ? 'No se puede leer la imagen' : `No se puede leer ${basename(f.path)}`;
    }
  }
  const sizes = [...new Set(textures.map((t) => `${t.w}×${t.h}`))];
  const size = sizes.length > 1 ? 'medidas distintas' : (sizes[0] ?? '');
  const format = ext(first.path);
  const n = frames.length;
  const mem = memReport(textures, kind);
  const detail = kind === 'sequence' ? `${n} fotogramas · ${size} · ${format}` : `${size} · ${format}`;
  return {
    id,
    kind,
    name,
    path,
    badge: kind === 'sequence' ? 'Secuencia' : 'Imagen',
    detail,
    problem,
    mem,
    async open() {
      return {
        title: name,
        meta: kind === 'sequence' ? `${n} fotogramas · ${size}` : `${format} · ${size}`,
        sides: [framesSide(format, `${fmtMB(mem.bytes)} en GPU`, name, frames.map(page))],
      };
    },
  };
}

export function useViewerTool() {
  const items = ref<ViewItem[]>([]);
  const loading = ref(false);
  const error = ref('');

  async function load(raw: FileEntry[]): Promise<ViewItem[]> {
    loading.value = true;
    error.value = '';
    try {
      const entries = withoutSystemFiles(raw);
      const atlases = entries.filter((e) => isAtlasPath(e.path)).sort((a, b) => a.path.localeCompare(b.path));
      const anims: SpineAnim[] = [];
      for (const a of atlases) anims.push(parseAtlas(a, await a.file.text(), entries));

      const out: ViewItem[] = [];
      for (const anim of anims) out.push(await spineItem(anim));

      // Spritesheets: los .json con "frames" y "meta" (los esqueletos de Spine no lo son)
      const skeletons = new Set(anims.map((a) => skeletonEntry(a)?.path.toLowerCase()));
      const sheets: SheetFile[] = [];
      for (const e of entries) {
        if (!/\.json$/i.test(e.path) || skeletons.has(e.path.toLowerCase())) continue;
        try {
          const data = parseSheetJson(JSON.parse(await e.file.text()));
          if (data) sheets.push({ path: e.path, data });
        } catch {
          /* no es JSON válido: se ignora */
        }
      }
      const byPath = new Map(entries.map((e) => [e.path.toLowerCase(), e]));
      const usedBySheets = new Set<string>();
      for (const group of groupPacks(sheets)) out.push(await sheetItem(group, byPath, usedBySheets));

      const { sequences, images } = classifyImages(entries, anims, usedBySheets);
      for (const s of sequences) out.push(await framesItem(`seq:${joinPath(s.dir, s.name)}:${s.ext}`, s.name, s.dir || s.name, s.frames, 'sequence'));
      for (const img of images) out.push(await framesItem(`img:${img.path}`, basename(img.path), img.path, [img], 'image'));

      if (!out.length) {
        error.value = entries.some((e) => IMAGE_RE.test(e.path) || isAtlasPath(e.path))
          ? 'No se encontró nada que se pueda ver.'
          : 'No hay animaciones ni imágenes. Carga un .atlas de Spine con su .json/.skel e imágenes, un spritesheet (.json + imagen), una secuencia de fotogramas o imágenes PNG, WebP o KTX2.';
      }
      items.value = out;
      return out;
    } catch (err) {
      error.value = errorMessage(err);
      return [];
    } finally {
      loading.value = false;
    }
  }

  function reset() {
    items.value = [];
    error.value = '';
  }

  return { items, loading, error, load, reset };
}
