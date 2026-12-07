import { Assets, type Texture } from 'pixi.js';
import { loadKTX2Texture } from '@/shared/ktx2/loadKTX2';
import type { ViewerPage } from './types';

/** Carga las texturas de las páginas como lo hace el juego. Devuelve también cómo liberarlas. */
export async function loadPageTextures(pages: Map<string, ViewerPage>, pma: boolean, cache: TextureCache): Promise<Map<string, Texture>> {
  const out = new Map<string, Texture>();
  await Promise.all(
    [...pages].map(async ([name, page]) => {
      out.set(name, await cache.get(page, pma));
    }),
  );
  return out;
}

/** Evita cargar dos veces la misma imagen cuando las dos versiones comparten páginas. */
export class TextureCache {
  private byBlob = new Map<Blob, Promise<Texture>>();
  /** Texturas de imagen cargadas con Assets (se liberan con Assets.unload) */
  private urls: string[] = [];
  /** Texturas KTX2 creadas a mano (se destruyen directamente) */
  private ktx2: Promise<Texture>[] = [];

  get(page: ViewerPage, pma: boolean): Promise<Texture> {
    let p = this.byBlob.get(page.data);
    if (!p) {
      const pagePma = page.pma ?? pma;
      // KTX2: como en el juego, sin mirar el "pma" (pixi.js/ktx2 lo ignora)
      p = page.kind === 'ktx2' ? this.loadKtx2(page.data) : this.loadImage(page.data, pagePma);
      if (page.kind === 'ktx2') this.ktx2.push(p);
      this.byBlob.set(page.data, p);
    }
    return p;
  }

  private async loadKtx2(blob: Blob): Promise<Texture> {
    return loadKTX2Texture(new Uint8Array(await blob.arrayBuffer()));
  }

  private async loadImage(blob: Blob, pma: boolean): Promise<Texture> {
    const url = URL.createObjectURL(blob);
    this.urls.push(url);
    // Igual que el cargador de atlas de spine-pixi
    return Assets.load<Texture>({
      src: url,
      parser: 'texture',
      data: { alphaMode: pma ? 'premultiplied-alpha' : 'premultiply-alpha-on-upload' },
    });
  }

  async destroy(): Promise<void> {
    for (const r of await Promise.allSettled(this.ktx2)) if (r.status === 'fulfilled') r.value.destroy(true);
    await Promise.allSettled(this.urls.map((url) => Assets.unload(url)));
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.byBlob.clear();
    this.ktx2 = [];
    this.urls = [];
  }
}
