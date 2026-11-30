import { describe, expect, it } from 'vitest';
import { frameGroups, groupPacks, parseSheetJson, sheetAnimations, sheetName, type SheetJson } from './spritesheet';

const f = { frame: { x: 0, y: 0, w: 1, h: 1 } };
const sheet = (frames: string[], extra: Partial<SheetJson> = {}): SheetJson => ({
  frames: Object.fromEntries(frames.map((n) => [n, f])),
  meta: {},
  ...extra,
});

describe('parseSheetJson', () => {
  it('acepta frames como objeto o lista', () => {
    expect(Object.keys(parseSheetJson({ frames: { 'a.png': f }, meta: {} })!.frames)).toEqual(['a.png']);
    expect(Object.keys(parseSheetJson({ frames: [{ filename: 'b.png', ...f }], meta: {} })!.frames)).toEqual(['b.png']);
  });
  it('rechaza lo que no es spritesheet (p. ej. un esqueleto de Spine)', () => {
    expect(parseSheetJson({ skeleton: { spine: '4.2' }, bones: [] })).toBeNull();
    expect(parseSheetJson({ frames: { a: 1 }, meta: {} })).toBeNull();
  });
});

describe('sheetAnimations', () => {
  it('usa las animaciones declaradas, la lista más larga entre partes', () => {
    const a = sheetAnimations([
      sheet(['s_1.png', 's_2.png'], { animations: { shine: ['s_1.png', 's_2.png', 's_3.png'] } }),
      sheet(['s_3.png'], { animations: {} }),
    ]);
    expect(a).toEqual([{ name: 'shine', frames: ['s_1.png', 's_2.png', 's_3.png'] }]);
  });
  it('usa las etiquetas de Aseprite', () => {
    const a = sheetAnimations([sheet(['f0', 'f1', 'f2', 'f3'], { meta: { frameTags: [{ name: 'idle', from: 0, to: 1 }, { name: 'run', from: 2, to: 3 }] } })]);
    expect(a.map((x) => `${x.name}:${x.frames.join(',')}`)).toEqual(['idle:f0,f1', 'run:f2,f3']);
  });
  it('sin animaciones, agrupa por numeración en orden numérico', () => {
    const a = sheetAnimations([sheet(['run_10.png', 'run_2.png', 'run_1.png', 'jump_1.png', 'jump_2.png'])]);
    expect(a).toEqual([
      { name: 'jump', frames: ['jump_1.png', 'jump_2.png'] },
      { name: 'run', frames: ['run_1.png', 'run_2.png', 'run_10.png'] },
    ]);
  });
  it('sin numeración, todos los fotogramas en orden', () => {
    expect(sheetAnimations([sheet(['b.png', 'a.png'])])).toEqual([{ name: 'Fotogramas', frames: ['a.png', 'b.png'] }]);
  });
});

describe('groupPacks', () => {
  it('junta las partes enlazadas', () => {
    const s = [
      { path: 'fx/shine-1.json', data: sheet([], { meta: { related_multi_packs: ['shine-0.json'] } }) },
      { path: 'fx/shine-0.json', data: sheet([], { meta: { related_multi_packs: ['shine-1.json'] } }) },
      { path: 'fx/otro.json', data: sheet([]) },
    ];
    expect(groupPacks(s).map((g) => g.map((x) => x.path))).toEqual([['fx/shine-0.json', 'fx/shine-1.json'], ['fx/otro.json']]);
  });
});

describe('frameGroups / sheetName', () => {
  it('ignora grupos de un solo fotograma', () => {
    expect(frameGroups(['a_1.png', 'b.png'])).toEqual([]);
  });
  it('quita el número de parte del nombre', () => {
    expect(sheetName('fx/shine_loop-0.json')).toBe('shine_loop');
    expect(sheetName('gamble.json')).toBe('gamble');
  });
});
