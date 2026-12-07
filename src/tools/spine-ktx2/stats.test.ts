import { describe, expect, it } from 'vitest';
import { memWarning, sortByMemory, summarize } from './stats';
import type { AtlasPage, PageStatus, SpineAnim } from './types';

const page = (w: number, h: number, status: PageStatus, target: AtlasPage['target'] = null): AtlasPage => ({
  name: 'p.webp', base: 'p', ext: 'webp', file: null, w, h, status, note: '', target, out: null, thumb: null,
});
const anim = (pages: AtlasPage[], name = 'a'): SpineAnim => ({ atlasPath: `${name}.atlas`, dir: '', name, text: '', pma: false, pages, extras: [] });

describe('memWarning', () => {
  it('sin aviso por debajo de 15 MB', () => {
    expect(memWarning(anim([page(1024, 1024, 'ready')]))).toBeNull(); // 4 MB
  });

  it('avisa por encima de 15 MB y dice si con KTX2 baja del límite', () => {
    const w = memWarning(anim([page(2048, 2048, 'ready')])); // 16 MB → 4 MB
    expect(w).toMatchObject({ state: 'convert', stuck: [], canShrink: true });
  });

  it('marca las páginas que no se pueden convertir (caso transition de G523)', () => {
    const w = memWarning(anim([page(1496, 1779, 'keep'), page(1496, 1658, 'keep'), page(600, 665, 'keep')]));
    expect(w).toMatchObject({ state: 'still', canShrink: false });
    expect(w?.stuck.map((p) => `${p.w}×${p.h}`)).toEqual(['1496×1779', '1496×1658', '600×665']);
  });

  it('"done" cuando ya está convertida y queda por debajo', () => {
    expect(memWarning(anim([page(2048, 2048, 'converted', { w: 2048, h: 2048 })]))?.state).toBe('done');
  });

  it('"still" si con el Max size elegido sigue por encima', () => {
    const w = memWarning(anim([page(8192, 4096, 'ready', { w: 8192, h: 4096 })])); // 128 MB → 32 MB
    expect(w).toMatchObject({ state: 'still', canShrink: true });
  });

  it('sin aviso si ya eran KTX2', () => {
    expect(memWarning(anim([page(4096, 4096, 'skip')]))).toBeNull();
  });
});

describe('sortByMemory', () => {
  const small = anim([page(512, 512, 'ready')], 'small');
  const big = anim([page(2048, 2048, 'ready')], 'big'); // 16 MB
  const huge = anim([page(4096, 2048, 'ready')], 'huge'); // 32 MB
  const other = anim([page(256, 256, 'ready')], 'other');

  it('pone primero las que superan 15 MB (de mayor a menor) y deja el resto en su orden', () => {
    expect(sortByMemory([small, big, other, huge], false).map((a) => a.name)).toEqual(['huge', 'big', 'small', 'other']);
  });

  it('con onlyOver, solo las que superan 15 MB', () => {
    expect(sortByMemory([small, big, other, huge], true).map((a) => a.name)).toEqual(['huge', 'big']);
  });
});

describe('summarize: memoria ahora', () => {
  it('cuenta lo convertido como KTX2 y lo pendiente como RGBA8', () => {
    const a = anim([page(2048, 2048, 'converted', { w: 2048, h: 2048 })], 'a');
    const b = anim([page(1024, 1024, 'ready', { w: 1024, h: 1024 })], 'b');
    const s = summarize([a, b]);
    expect(s.memNow).toBe(2048 * 2048 + 1024 * 1024 * 4);
    expect(s.memBefore).toBe((2048 * 2048 + 1024 * 1024) * 4);
    expect(s.memAfter).toBe(2048 * 2048 + 1024 * 1024);
  });
});
