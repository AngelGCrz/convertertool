// Spritesheets (formato JSON de TexturePacker / pixi.js, también Aseprite): qué animaciones contienen.
import { basename, dirname, joinPath } from './paths';

export interface FrameData {
  frame: { x: number; y: number; w: number; h: number };
  [key: string]: unknown;
}

export interface SheetJson {
  frames: Record<string, FrameData>;
  animations?: Record<string, string[]>;
  meta: {
    image?: string;
    size?: { w: number; h: number };
    related_multi_packs?: string[];
    frameTags?: { name: string; from: number; to: number }[];
    [key: string]: unknown;
  };
}

/** Lee un .json de spritesheet. Admite "frames" como objeto (hash) o como lista (array). null si no lo es. */
export function parseSheetJson(data: unknown): SheetJson | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as { frames?: unknown; meta?: unknown; animations?: unknown };
  if (!d.meta || typeof d.meta !== 'object' || !d.frames || typeof d.frames !== 'object') return null;
  let frames: Record<string, FrameData>;
  if (Array.isArray(d.frames)) {
    frames = {};
    for (const f of d.frames as (FrameData & { filename?: string })[]) if (f?.filename && f.frame) frames[f.filename] = f;
  } else {
    frames = d.frames as Record<string, FrameData>;
  }
  if (!Object.values(frames).some((f) => f && typeof f === 'object' && 'frame' in f)) return null;
  return { ...(d as SheetJson), frames };
}

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const stem = (name: string) => name.replace(/\.[a-z0-9]+$/i, '');

/** Agrupa nombres de fotograma por prefijo + número final ("run_1.png", "run_2.png"…). Grupos de 2 o más. */
export function frameGroups(names: string[]): { name: string; frames: string[] }[] {
  const groups = new Map<string, { name: string; items: { n: number; f: string }[] }>();
  for (const f of names) {
    const m = /^(.*?)(\d+)$/.exec(stem(basename(f)));
    if (!m) continue;
    const key = `${dirname(f)}|${m[1]!.toLowerCase()}`;
    let g = groups.get(key);
    if (!g) {
      g = { name: m[1]!.replace(/[\s_\-.]+$/, '') || stem(basename(f)), items: [] };
      groups.set(key, g);
    }
    g.items.push({ n: Number(m[2]), f });
  }
  return [...groups.values()]
    .filter((g) => g.items.length >= 2)
    .map((g) => ({ name: g.name, frames: g.items.sort((a, b) => a.n - b.n || natural(a.f, b.f)).map((i) => i.f) }))
    .sort((a, b) => natural(a.name, b.name));
}

/**
 * Animaciones de un spritesheet (todas sus partes juntas):
 * 1. las que declara el .json ("animations"),
 * 2. si no, las etiquetas de Aseprite ("meta.frameTags"),
 * 3. si no, los fotogramas agrupados por numeración,
 * 4. si no, todos los fotogramas en orden.
 */
export function sheetAnimations(packs: SheetJson[]): { name: string; frames: string[] }[] {
  const declared = new Map<string, string[]>();
  for (const p of packs) {
    for (const [name, frames] of Object.entries(p.animations ?? {})) {
      if (Array.isArray(frames) && frames.length > (declared.get(name)?.length ?? 0)) declared.set(name, frames);
    }
  }
  if (declared.size) return [...declared].map(([name, frames]) => ({ name, frames })).sort((a, b) => natural(a.name, b.name));

  const all = packs.flatMap((p) => Object.keys(p.frames));
  const tags = packs.find((p) => p.meta.frameTags?.length)?.meta.frameTags;
  if (tags) {
    const order = Object.keys(packs.find((p) => p.meta.frameTags?.length)!.frames);
    const out = tags.map((t) => ({ name: t.name, frames: order.slice(t.from, t.to + 1) })).filter((a) => a.frames.length);
    if (out.length) return out;
  }

  const groups = frameGroups(all);
  if (groups.length) return groups;
  return [{ name: 'Fotogramas', frames: [...all].sort(natural) }];
}

/**
 * Junta las partes de un mismo spritesheet repartido en varias imágenes ("anim-0.json", "anim-1.json"),
 * enlazadas por "meta.related_multi_packs". Cada grupo va ordenado por nombre.
 */
export function groupPacks<T extends { path: string; data: SheetJson }>(sheets: T[]): T[][] {
  // Rutas repetidas (p. ej. archivos sueltos de dos carpetas con el mismo nombre): no se enlazan, por no saber cuál es
  const seen = new Map<string, number>();
  for (const s of sheets) seen.set(s.path.toLowerCase(), (seen.get(s.path.toLowerCase()) ?? 0) + 1);
  const byPath = new Map(sheets.filter((s) => seen.get(s.path.toLowerCase()) === 1).map((s) => [s.path.toLowerCase(), s]));
  const parent = new Map<T, T>();
  const find = (s: T): T => {
    let r = s;
    while (parent.get(r) && parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  for (const s of sheets) parent.set(s, s);
  for (const s of sheets) {
    if (seen.get(s.path.toLowerCase())! > 1) continue;
    for (const rel of s.data.meta.related_multi_packs ?? []) {
      const other = byPath.get(joinPath(dirname(s.path), rel).toLowerCase());
      if (other) parent.set(find(other), find(s));
    }
  }
  const groups = new Map<T, T[]>();
  for (const s of sheets) {
    const r = find(s);
    groups.set(r, [...(groups.get(r) ?? []), s]);
  }
  return [...groups.values()].map((g) => g.sort((a, b) => natural(a.path, b.path)));
}

/** Nombre del spritesheet sin el número de parte: "shine_loop-0.json" → "shine_loop". */
export const sheetName = (path: string) => stem(basename(path)).replace(/[-_.]\d+$/, '');
