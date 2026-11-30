// Cómo se crea cada cosa que el visor sabe mostrar. pixi.js y Spine se importan dentro de `create`
// para que solo se descarguen al abrir el visor.
import type { SheetJson } from '@/shared/spritesheet';
import type { ViewerPage, ViewerSide } from './types';
import type { SpineVersion } from './version';

export interface SpineData {
  version: SpineVersion;
  atlasText: string;
  /** El .atlas declara "pma: true" */
  pma: boolean;
  /** Imagen de cada página, por el nombre que tiene en el .atlas */
  pages: Map<string, ViewerPage>;
  skeleton: Uint8Array;
  isJson: boolean;
}

export function spineSide(label: string, detail: string | undefined, data: SpineData): ViewerSide {
  return {
    label,
    detail,
    async create({ cache }) {
      const [{ createSpine }, { loadPageTextures }] = await Promise.all([import('./runtimes'), import('./textures')]);
      const pages = await loadPageTextures(data.pages, data.pma, cache);
      return createSpine(data.version, { atlasText: data.atlasText, pages, skeleton: data.skeleton, isJson: data.isJson });
    },
  };
}

/** Fotogramas en orden (una sola imagen = secuencia de 1). Las imágenes se tratan como alfa sin premultiplicar. */
export function framesSide(label: string, detail: string | undefined, name: string, frames: ViewerPage[], fps = 24): ViewerSide {
  return {
    label,
    detail,
    async create({ cache }) {
      const { createFrameAnimations } = await import('./frames');
      const textures = await Promise.all(frames.map((f) => cache.get(f, false)));
      return createFrameAnimations([{ name, textures }], fps);
    },
  };
}

export interface SheetPart {
  data: SheetJson;
  image: ViewerPage;
}

/**
 * Spritesheet (una o varias imágenes): se recorta con la clase Spritesheet de pixi.js, igual que en el juego,
 * así que los fotogramas recortados (trim) o girados quedan en su sitio.
 */
export function spritesheetSide(
  label: string,
  detail: string | undefined,
  parts: SheetPart[],
  animations: { name: string; frames: string[] }[],
  fps = 24,
): ViewerSide {
  return {
    label,
    detail,
    async create({ cache }) {
      const [{ Spritesheet }, { createFrameAnimations }] = await Promise.all([import('pixi.js'), import('./frames')]);
      const textures: Record<string, import('pixi.js').Texture> = {};
      const sheets: InstanceType<typeof Spritesheet>[] = [];
      for (const part of parts) {
        const base = await cache.get(part.image, false);
        // Sin "related_multi_packs": las otras partes ya se cargan aquí
        const data = { ...part.data, meta: { ...part.data.meta, related_multi_packs: undefined } };
        const sheet = new Spritesheet(base, data as never);
        Object.assign(textures, await sheet.parse());
        sheets.push(sheet);
      }
      const anims = animations
        .map((a) => ({ name: a.name, textures: a.frames.map((f) => textures[f]).filter((t) => !!t) }))
        .filter((a) => a.textures.length);
      if (!anims.length) throw new Error('El .json no tiene fotogramas que coincidan con la imagen.');
      const handle = createFrameAnimations(anims, fps);
      const destroy = handle.destroy;
      handle.destroy = () => {
        destroy();
        for (const s of sheets) s.destroy(false);
      };
      return handle;
    },
  };
}
