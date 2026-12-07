import type { Container } from 'pixi.js';
import type { SkeletonInfo } from '@/shared/spine/blend';
import type { TextureCache } from './textures';

/** Una imagen: normal (PNG/WebP) o KTX2. */
export interface ViewerPage {
  kind: 'image' | 'ktx2';
  data: Blob;
  /** Alfa premultiplicado de esta página; si no se indica, vale el "pma" del .atlas */
  pma?: boolean;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Lo que el visor sabe reproducir: un esqueleto de Spine, una secuencia de fotogramas o una imagen. */
export interface ViewerHandle {
  readonly view: Container;
  readonly animations: string[];
  readonly skins: string[];
  /** Solo en Spine: modos de mezcla y capas de pantalla */
  readonly info?: SkeletonInfo;
  /** Solo en Spine: slots que no se dibujan (tampoco cuentan para encuadrar) */
  setHiddenSlots?(names: string[]): void;
  setAnimation(name: string, loop: boolean): void;
  setSkin(name: string): void;
  /** Avanza `dt` segundos */
  update(dt: number): void;
  /** Salta al segundo `t` */
  seek(t: number): void;
  time(): number;
  duration(): number;
  /** Rectángulo que cubre toda la animación actual, en coordenadas de `view` */
  animationBounds(): Rect;
  /** Solo en secuencias de fotogramas: fotogramas por segundo */
  fps?: { get(): number; set(fps: number): void };
  /** Solo en secuencias de fotogramas: fotograma actual (1…n) y total */
  frame?(): { index: number; count: number };
  destroy(): void;
}

/** Una versión de lo que se muestra (con dos, el visor las compara sincronizadas). */
export interface ViewerSide {
  label: string;
  /** Texto pequeño bajo la etiqueta, p. ej. "33,0 MB en GPU" */
  detail?: string;
  /** Carga lo necesario y crea lo que se reproduce */
  create(ctx: { cache: TextureCache }): Promise<ViewerHandle>;
}

export interface ViewerInput {
  title: string;
  /** Texto junto al título, p. ej. "Spine 4.2" o "48 fotogramas" */
  meta?: string;
  /** 1 (solo ver) o 2 (comparar) */
  sides: ViewerSide[];
}
