import { joinPath } from './paths';

/** Archivo con su ruta relativa dentro de lo que cargó el usuario ("carpeta/sub/archivo.ext"). */
export interface FileEntry {
  path: string;
  file: File;
}

/** Lee lo que se suelta en la página, recorriendo carpetas si el navegador lo permite. */
export async function entriesFromDrop(dataTransfer: DataTransfer): Promise<FileEntry[]> {
  const out: FileEntry[] = [];
  const items = [...dataTransfer.items]
    .map((it) => it.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => !!e);
  if (!items.length) {
    for (const f of dataTransfer.files) out.push({ path: f.name, file: f });
    return out;
  }
  async function walk(entry: FileSystemEntry, prefix: string): Promise<void> {
    if (entry.isFile) {
      const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
      out.push({ path: joinPath(prefix, entry.name), file });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      const children: FileSystemEntry[] = [];
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        children.push(...batch);
      }
      for (const c of children) await walk(c, joinPath(prefix, entry.name));
    }
  }
  for (const e of items) await walk(e, '');
  return out;
}

export function entriesFromInput(fileList: FileList): FileEntry[] {
  return [...fileList].map((f) => ({ path: f.webkitRelativePath || f.name, file: f }));
}

/** Quita archivos ocultos y basura del sistema (.DS_Store, __MACOSX, Thumbs.db). */
export function withoutSystemFiles(entries: FileEntry[]): FileEntry[] {
  return entries.filter((e) => !/(^|\/)(\.|__MACOSX)/.test(e.path) && !/thumbs\.db$/i.test(e.path));
}

/** Nombre de la carpeta raíz si todo cuelga de una sola; si no, el valor por defecto. */
export function rootFolderName(entries: FileEntry[], fallback: string): string {
  const roots = new Set(entries.map((e) => e.path.split('/')[0]));
  const [only] = roots;
  return roots.size === 1 && only && entries.some((e) => e.path.includes('/')) ? only : fallback;
}

export async function readBytes(file: Blob): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await file.arrayBuffer());
}
