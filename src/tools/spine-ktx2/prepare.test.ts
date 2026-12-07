import { describe, expect, it } from 'vitest';
import type { RegionUse } from '@/shared/spine/blend';
import { preparePixels } from './prepare';

// 2×2: un píxel rojo opaco, uno rojo al 50 % y dos transparentes con color "basura" verde
const img = () => ({ w: 2, h: 2, px: new Uint8Array([255, 0, 0, 255, 255, 0, 0, 128, 0, 255, 0, 0, 0, 255, 0, 0]) });
const T = { w: 2, h: 2 };

describe('preparePixels', () => {
  it('premultiply multiplica el color por el alfa', () => {
    expect([...preparePixels(img(), false, T, 'premultiply').px.slice(4, 8)]).toEqual([128, 0, 0, 128]);
  });
  it('keep no toca nada', () => {
    expect([...preparePixels(img(), false, T, 'keep').px]).toEqual([...img().px]);
  });
  it('clear pone a negro los transparentes', () => {
    expect([...preparePixels(img(), false, T, 'clear').px.slice(8)]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });
  it('bleed rellena los transparentes con el color vecino y deja el alfa', () => {
    expect([...preparePixels(img(), false, T, 'bleed').px.slice(8)]).toEqual([255, 0, 0, 0, 255, 0, 0, 0]);
  });
  it('discard deja todo opaco y avisa', () => {
    const r = preparePixels(img(), false, T, 'discard');
    expect([...r.px].filter((_, i) => i % 4 === 3)).toEqual([255, 255, 255, 255]);
    expect(r.note).not.toBe('');
  });
  it('al reducir sin premultiplicar, el color transparente no ensucia el borde', () => {
    const r = preparePixels(img(), false, { w: 1, h: 1 }, 'keep');
    expect([...r.px]).toEqual([255, 0, 0, 96]);
  });
  it('si el original ya era pma, los modos sin premultiplicar lo deshacen', () => {
    const src = { w: 1, h: 1, px: new Uint8Array([128, 0, 0, 128]) };
    expect([...preparePixels(src, true, { w: 1, h: 1 }, 'keep').px]).toEqual([255, 0, 0, 128]);
  });

  describe('Optimizar para Pixi', () => {
    // 4×1: x=0..1 una imagen, x=2..3 otra; todos los píxeles rojos al 50 %
    const strip = () => ({ w: 4, h: 1, px: new Uint8Array([255, 0, 0, 128, 255, 0, 0, 128, 255, 0, 0, 128, 255, 0, 0, 128]) });
    const region = (name: string, x0: number, x1: number, blends: RegionUse['blends']): RegionUse => ({ page: 'p.png', name, u: x0 / 4, v: 0, u2: x1 / 4, v2: 1, blends });
    const T4 = { w: 4, h: 1 };
    it('premultiplica las imágenes de Multiply y Screen y deja el resto sin premultiplicar', () => {
      const r = preparePixels(strip(), false, T4, 'bleed', true, [region('normal', 0, 2, ['normal']), region('sombra', 2, 4, ['multiply'])]);
      expect([...r.px.slice(0, 4)]).toEqual([255, 0, 0, 128]);
      expect([...r.px.slice(8, 12)]).toEqual([128, 0, 0, 128]);
      expect(r.note).toBe('');
    });
    it('Screen también va premultiplicado; Additive no', () => {
      const r = preparePixels(strip(), false, T4, 'bleed', true, [region('add', 0, 2, ['additive']), region('scr', 2, 4, ['screen'])]);
      expect([...r.px.slice(4, 8)]).toEqual([255, 0, 0, 128]);
      expect([...r.px.slice(12, 16)]).toEqual([128, 0, 0, 128]);
    });
    it('avisa si una imagen la usan a la vez Normal y Multiply/Screen', () => {
      expect(preparePixels(strip(), false, T4, 'bleed', true, [region('x', 0, 4, ['normal', 'screen'])]).note).toContain('a la vez');
    });
    it('con Premultiply alpha no cambia nada', () => {
      const regions = [region('normal', 0, 2, ['normal'])];
      expect([...preparePixels(strip(), false, T4, 'premultiply', true, regions).px]).toEqual([...preparePixels(strip(), false, T4, 'premultiply').px]);
    });
    it('con Keep también premultiplica solo Multiply/Screen', () => {
      const r = preparePixels(strip(), false, T4, 'keep', true, [region('a', 0, 2, ['normal']), region('m', 2, 4, ['multiply'])]);
      expect([...r.px.slice(0, 4)]).toEqual([255, 0, 0, 128]);
      expect([...r.px.slice(8, 12)]).toEqual([128, 0, 0, 128]);
    });
  });
});
