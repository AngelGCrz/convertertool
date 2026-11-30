// Animaciones por fotogramas (secuencias, spritesheets o una sola imagen) como algo reproducible en el visor.
import { Container, Sprite, type Texture } from 'pixi.js';
import type { Rect, ViewerHandle } from './types';

export interface FrameAnimation {
  name: string;
  textures: Texture[];
}

export function createFrameAnimations(anims: FrameAnimation[], initialFps = 24): ViewerHandle {
  if (!anims.length || !anims[0]!.textures.length) throw new Error('No hay fotogramas que mostrar.');
  const view = new Container();
  const sprite = new Sprite(anims[0]!.textures[0]);
  // Centrado según el tamaño original del fotograma: los recortados (trim) quedan en su sitio
  sprite.anchor.set(0.5);
  view.addChild(sprite);

  let current = anims[0]!;
  let fps = initialFps;
  let t = 0;
  let loop = true;
  const count = () => current.textures.length;
  const duration = () => (count() > 1 ? count() / fps : 0);
  const index = () => {
    const d = duration();
    if (!d) return 0;
    const tt = loop ? t % d : Math.min(t, d - 1e-6);
    return Math.min(count() - 1, Math.floor(tt * fps));
  };
  const show = () => {
    sprite.texture = current.textures[index()]!;
  };

  return {
    view,
    animations: anims.map((a) => a.name),
    skins: [],
    setAnimation(name, l) {
      current = anims.find((a) => a.name === name) ?? anims[0]!;
      loop = l;
      t = 0;
      show();
    },
    setSkin() {},
    update(dt) {
      t += dt;
      show();
    },
    seek(time) {
      t = time;
      show();
    },
    time() {
      const d = duration();
      return !d ? 0 : loop ? t % d : Math.min(t, d);
    },
    duration,
    animationBounds(): Rect {
      let w = 0;
      let h = 0;
      for (const tex of current.textures) {
        w = Math.max(w, tex.width);
        h = Math.max(h, tex.height);
      }
      return { x: -w / 2, y: -h / 2, width: w, height: h };
    },
    fps: {
      get: () => fps,
      set(v) {
        // Mantener el fotograma actual al cambiar la velocidad
        const frame = t * fps;
        fps = Math.max(1, Math.min(120, v));
        t = frame / fps;
        show();
      },
    },
    frame() {
      return { index: index() + 1, count: count() };
    },
    destroy() {
      view.destroy({ children: true });
    },
  };
}
