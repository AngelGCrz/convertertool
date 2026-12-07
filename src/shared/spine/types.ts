import type { FileEntry } from '@/shared/files';
import type { SkeletonInfo } from './blend';

export interface Size {
  w: number;
  h: number;
}

/** Estado de una página. Lo usa sobre todo el conversor; para solo ver, basta con 'ready'/'skip'/'missing'. */
export type PageStatus =
  | 'ready' // se va a convertir
  | 'keep' // se copia sin convertir (medidas no válidas para KTX2)
  | 'working'
  | 'converted'
  | 'skip' // ya era KTX2
  | 'missing' // el .atlas la nombra pero no está en la carpeta
  | 'bad'; // no se pudo leer o falló la conversión

/** Una página (imagen) de un .atlas de Spine. */
export interface AtlasPage {
  /** Nombre tal como aparece en el .atlas, p. ej. "hero.png" */
  name: string;
  /** Nombre sin extensión */
  base: string;
  ext: 'webp' | 'png' | 'ktx2';
  file: File | null;
  w: number;
  h: number;
  status: PageStatus;
  note: string;
  target: Size | null;
  out: Uint8Array<ArrayBuffer> | null;
  thumb: string | null;
}

/** Una animación: un .atlas con sus páginas y los archivos que lo acompañan (.json/.skel). */
export interface SpineAnim {
  atlasPath: string;
  dir: string;
  name: string;
  text: string;
  /** El .atlas declara "pma: true" (las imágenes ya vienen con alfa premultiplicado) */
  pma: boolean;
  pages: AtlasPage[];
  extras: FileEntry[];
  /** Modos de mezcla y capas de pantalla del esqueleto (se lee al cargar; null si no se pudo) */
  info?: SkeletonInfo | null;
}

