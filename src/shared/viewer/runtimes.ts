// Runtimes de Spine 4.2 y 4.3 para pixi.js v8 funcionando a la vez.
//
// Los dos paquetes registran en pixi un "render pipe" con el mismo nombre ('spine'), así que el que se
// importa después pisa al otro. Para que convivan, se registra una copia de cada pipe con nombre propio
// ('spine42' / 'spine43') y cada Spine creado aquí se dirige a la suya.
import { Assets, extensions, type Container, type Texture } from 'pixi.js';
import { BLEND_BY_INDEX, screenLayers, type AttachmentSize, type RegionUse, type SkeletonInfo } from '@/shared/spine/blend';
import type { Rect, ViewerHandle } from './types';
import * as S42 from 'spine42';
import * as S43 from 'spine43';
import type { SpineVersion } from './version';

type PipeClass = (new (...args: never[]) => unknown) & { extension: { name: string } & Record<string, unknown> };

function registerPipe(Pipe: PipeClass, name: string): void {
  const Renamed = class extends (Pipe as unknown as new (...args: unknown[]) => object) {
    static extension = { ...Pipe.extension, name };
  };
  extensions.add(Renamed as never);
}
registerPipe(S42.SpinePipe as unknown as PipeClass, 'spine42');
registerPipe(S43.SpinePipe as unknown as PipeClass, 'spine43');

// Los blob: no tienen extensión y los workers de pixi no pueden leerlos desde file://
Assets.setPreferences({ preferWorkers: false });

export interface SpineSource {
  atlasText: string;
  /** Textura de cada página, por el nombre que tiene en el .atlas */
  pages: Map<string, Texture>;
  skeleton: Uint8Array;
  isJson: boolean;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function readData(R: any, atlas: any, src: Pick<SpineSource, 'skeleton' | 'isJson'>): any {
  const loader = new R.AtlasAttachmentLoader(atlas);
  const parser = src.isJson ? new R.SkeletonJson(loader) : new R.SkeletonBinary(loader);
  return parser.readSkeletonData(src.isJson ? new TextDecoder().decode(src.skeleton) : src.skeleton);
}

/**
 * Slots Normal, Additive o Screen semitransparentes en su pose inicial o en alguna clave de color de una animación.
 * pixi.js aplica dos veces su transparencia con KTX2 (modos "-npm"): en el juego se ven más tenues que con PNG.
 * Multiply no: con KTX2 se mezcla con alfa premultiplicado, como el PNG.
 */
function fadedSlots(data: any): string[] {
  const out = new Set<string>();
  // Semitransparente de verdad: una clave con alfa intermedio, o un fundido de más de 0,1 s entre dos claves
  // (aparecer o desaparecer en 1–2 fotogramas no se nota)
  const alphaAt = (frames: ArrayLike<number>, entries: number, index: number) => {
    for (let i = 0; i + index < frames.length; i += entries) {
      const a = frames[i + index]!;
      if (a > 0.01 && a < 0.99) return true;
      const next = i + entries + index < frames.length ? frames[i + entries + index]! : a;
      if (Math.abs(next - a) > 0.01 && frames[i + entries]! - frames[i]! > 0.1) return true;
    }
    return false;
  };
  const check = (slotIndex: number) => {
    const slot = data.slots[slotIndex];
    if (slot && BLEND_BY_INDEX[slot.blendMode] !== 'multiply') out.add(slot.name);
  };
  data.slots.forEach((slot: any, i: number) => {
    const a = (slot.setup?.color ?? slot.color)?.a;
    if (a > 0.01 && a < 0.99) check(i);
  });
  for (const anim of data.animations) {
    for (const t of anim.timelines) {
      if (typeof t.slotIndex !== 'number' || !t.frames) continue;
      // RGBA y RGBA2: tiempo, r, g, b, a…; Alpha: tiempo, a
      const rgba = [S42.RGBATimeline, S42.RGBA2Timeline, S43.RGBATimeline, S43.RGBA2Timeline].some((C) => t instanceof C);
      const alpha = t instanceof S42.AlphaTimeline || t instanceof S43.AlphaTimeline;
      const semi = rgba ? alphaAt(t.frames, t.getFrameEntries(), 4) : alpha ? alphaAt(t.frames, 2, 1) : false;
      if (semi) check(t.slotIndex);
    }
  }
  return [...out];
}

/** Modos de mezcla de cada slot y capas de pantalla, a partir del esqueleto ya leído. */
function describe(data: any): SkeletonInfo {
  const info: SkeletonInfo = { blends: { normal: [], additive: [], multiply: [], screen: [] }, layers: [], regions: [], faded: [] };
  const regions = new Map<any, RegionUse>();
  const blendOf = (slot: any) => BLEND_BY_INDEX[slot.blendMode] ?? 'normal';
  for (const slot of data.slots) info.blends[blendOf(slot)].push(slot.name);
  const sizes: AttachmentSize[] = [];
  for (const skin of data.skins) {
    for (const entry of skin.getAttachments()) {
      const a = entry.attachment;
      const region = a.region ?? a.sequence?.regions?.[0];
      if (!region) continue;
      const slotBlend = blendOf(data.slots[entry.slotIndex]);
      for (const r of [a.region, ...(a.sequence?.regions ?? [])]) {
        if (!r?.page) continue;
        let use = regions.get(r);
        if (!use) regions.set(r, (use = { page: r.page.name, name: r.name, u: r.u, v: r.v, u2: r.u2, v2: r.v2, blends: [] }));
        if (!use.blends.includes(slotBlend)) use.blends.push(slotBlend);
      }
      let drawnW = 0;
      let drawnH = 0;
      if (a instanceof S42.RegionAttachment || a instanceof S43.RegionAttachment) {
        drawnW = Math.abs(a.width * a.scaleX);
        drawnH = Math.abs(a.height * a.scaleY);
      } else if ((a instanceof S42.MeshAttachment || a instanceof S43.MeshAttachment) && !a.bones) {
        // Malla sin pesos: los vértices son x, y locales
        const v: ArrayLike<number> = a.vertices;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i + 1 < v.length; i += 2) {
          minX = Math.min(minX, v[i]!);
          maxX = Math.max(maxX, v[i]!);
          minY = Math.min(minY, v[i + 1]!);
          maxY = Math.max(maxY, v[i + 1]!);
        }
        drawnW = maxX - minX;
        drawnH = maxY - minY;
      } else continue;
      const regionW = region.originalWidth || region.width;
      const regionH = region.originalHeight || region.height;
      const slot = data.slots[entry.slotIndex];
      sizes.push({ slot: slot.name, blend: blendOf(slot), regionW, regionH, drawnW, drawnH });
    }
  }
  info.layers = screenLayers(sizes);
  info.regions = [...regions.values()];
  info.faded = fadedSlots(data);
  return info;
}

/** Lee el esqueleto sin cargar imágenes (basta el .atlas) y dice qué modos de mezcla y capas tiene. */
export function inspectSkeleton(version: SpineVersion, src: Pick<SpineSource, 'atlasText' | 'skeleton' | 'isJson'>): SkeletonInfo {
  const R: any = version === '4.2' ? S42 : S43;
  return describe(readData(R, new R.TextureAtlas(src.atlasText), src));
}

export function createSpine(version: SpineVersion, src: SpineSource): ViewerHandle {
  const R: any = version === '4.2' ? S42 : S43;

  const atlas = new R.TextureAtlas(src.atlasText);
  for (const page of atlas.pages) {
    const tex = src.pages.get(page.name);
    if (!tex) throw new Error(`Falta la textura de la página ${page.name}`);
    page.setTexture(R.SpineTexture.from(tex.source));
  }
  const data = readData(R, atlas, src);

  const spine: any = new R.Spine({ skeletonData: data, autoUpdate: false });
  spine.renderPipeId = version === '4.2' ? 'spine42' : 'spine43';

  const skeleton = spine.skeleton;
  const setSkin = (name: string) => {
    if (version === '4.2') skeleton.setSkinByName(name);
    else skeleton.setSkin(name);
    if (version === '4.2') skeleton.setSlotsToSetupPose();
    else skeleton.setupPoseSlots();
  };
  // getCurrent(0) en 4.2, getTrack(0) en 4.3; `tracks` existe en las dos
  const current = () => spine.state.tracks[0] ?? null;

  // Slots ocultos: se les quita la imagen tras cada actualización (la animación podría volver a ponerla).
  // En 4.3 se dibuja la pose aplicada (`appliedPose`); en 4.2, el propio slot.
  let hidden = new Set<string>();
  const step = (dt: number) => {
    spine.update(dt);
    if (!hidden.size) return;
    for (const slot of skeleton.slots) {
      if (hidden.has(slot.data.name)) (slot.appliedPose ?? slot).setAttachment(null);
    }
  };

  return {
    view: spine as Container,
    info: describe(data),
    animations: data.animations.map((a: any) => a.name as string),
    skins: data.skins.map((s: any) => s.name as string),
    setAnimation(name, loop) {
      spine.state.setAnimation(0, name, loop);
      step(0);
    },
    setSkin(name) {
      setSkin(name);
      step(0);
    },
    setHiddenSlots(names) {
      const restore = [...hidden].some((n) => !names.includes(n));
      hidden = new Set(names);
      // Los que vuelven a verse recuperan su imagen de la pose inicial; la animación la ajusta en step(0)
      if (restore) {
        if (version === '4.2') skeleton.setSlotsToSetupPose();
        else skeleton.setupPoseSlots();
      }
      step(0);
    },
    update(dt) {
      step(dt);
    },
    seek(t) {
      const entry = current();
      if (!entry) return;
      entry.trackTime = t;
      step(0);
    },
    time() {
      const entry = current();
      if (!entry) return 0;
      const d = entry.animation?.duration ?? 0;
      return entry.loop && d > 0 ? entry.trackTime % d : Math.min(entry.trackTime, d);
    },
    duration() {
      return current()?.animation?.duration ?? 0;
    },
    animationBounds(samples = 30): Rect {
      const entry = current();
      const d = entry?.animation?.duration ?? 0;
      const saved = entry?.trackTime ?? 0;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const n = entry && d > 0 ? samples : 1;
      for (let i = 0; i < n; i++) {
        if (entry && d > 0) {
          entry.trackTime = (d * i) / (n - 1);
          step(0);
        }
        const b = (spine as Container).getLocalBounds();
        if (b.width <= 0 || b.height <= 0) continue;
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.width);
        maxY = Math.max(maxY, b.y + b.height);
      }
      if (entry && d > 0) {
        entry.trackTime = saved;
        step(0);
      }
      return minX === Infinity ? { x: -50, y: -50, width: 100, height: 100 } : { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    },
    destroy() {
      spine.destroy();
      atlas.dispose?.();
    },
  };
}
