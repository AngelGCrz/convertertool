import { describe, expect, it } from 'vitest';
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
});
