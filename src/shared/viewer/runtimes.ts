// Runtimes de Spine 4.2 y 4.3 para pixi.js v8 funcionando a la vez.
//
// Los dos paquetes registran en pixi un "render pipe" con el mismo nombre ('spine'), así que el que se
// importa después pisa al otro. Para que convivan, se registra una copia de cada pipe con nombre propio
// ('spine42' / 'spine43') y cada Spine creado aquí se dirige a la suya.
import { Assets, extensions, type Container, type Texture } from 'pixi.js';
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
export function createSpine(version: SpineVersion, src: SpineSource): ViewerHandle {
  const R: any = version === '4.2' ? S42 : S43;

  const atlas = new R.TextureAtlas(src.atlasText);
  for (const page of atlas.pages) {
    const tex = src.pages.get(page.name);
    if (!tex) throw new Error(`Falta la textura de la página ${page.name}`);
    page.setTexture(R.SpineTexture.from(tex.source));
  }
  const loader = new R.AtlasAttachmentLoader(atlas);
  const parser = src.isJson ? new R.SkeletonJson(loader) : new R.SkeletonBinary(loader);
  const data = parser.readSkeletonData(src.isJson ? new TextDecoder().decode(src.skeleton) : src.skeleton);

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

  return {
    view: spine as Container,
    animations: data.animations.map((a: any) => a.name as string),
    skins: data.skins.map((s: any) => s.name as string),
    setAnimation(name, loop) {
      spine.state.setAnimation(0, name, loop);
      spine.update(0);
    },
    setSkin(name) {
      setSkin(name);
      spine.update(0);
    },
    update(dt) {
      spine.update(dt);
    },
    seek(t) {
      const entry = current();
      if (!entry) return;
      entry.trackTime = t;
      spine.update(0);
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
          spine.update(0);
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
        spine.update(0);
      }
      return minX === Infinity ? { x: -50, y: -50, width: 100, height: 100 } : { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    },
    destroy() {
      spine.destroy();
      atlas.dispose?.();
    },
  };
}
