import { describe, expect, it } from 'vitest';
import type { FileEntry } from '@/shared/files';
import { parseAtlas, rewriteAtlas } from './atlas';

const entry = (path: string): FileEntry => ({ path, file: new File([], path.split('/').pop()!) });

const ATLAS = ['', 'hero.png', 'size: 2048,2048', 'pma: true', 'head', '  bounds: 0,0,10,10', '', 'hero_2.webp', 'size: 512,512', 'body', ''].join('\r\n');

describe('parseAtlas', () => {
  const atlas = entry('chars/hero/hero.atlas');
  const entries = [atlas, entry('chars/hero/hero.png'), entry('chars/hero/hero.json'), entry('chars/other/other.json')];
  const anim = parseAtlas(atlas, ATLAS, entries);

  it('lee nombre, carpeta y pma', () => {
    expect(anim.name).toBe('hero');
    expect(anim.dir).toBe('chars/hero');
    expect(anim.pma).toBe(true);
  });
  it('encuentra las páginas y marca las que faltan', () => {
    expect(anim.pages.map((p) => [p.name, p.status])).toEqual([
      ['hero.png', 'ready'],
      ['hero_2.webp', 'missing'],
    ]);
  });
  it('solo copia los .json/.skel de su carpeta', () => {
    expect(anim.extras.map((e) => e.path)).toEqual(['chars/hero/hero.json']);
  });
});

describe('rewriteAtlas', () => {
  it('renombra las páginas respetando CRLF', () => {
    const out = rewriteAtlas(ATLAS, new Map([['hero.png', 'hero.ktx2']]));
    expect(out).toBe(ATLAS.replace('hero.png', 'hero.ktx2'));
  });
  it('escribe pma: true en la página indicada', () => {
    const out = rewriteAtlas(ATLAS, new Map(), new Map([['hero_2.webp', true]]));
    expect(out).toBe(ATLAS.replace('size: 512,512\r\n', 'size: 512,512\r\npma: true\r\n'));
  });
  it('quita el pma de la página indicada', () => {
    const out = rewriteAtlas(ATLAS, new Map([['hero.png', 'hero.ktx2']]), new Map([['hero.png', false]]));
    expect(out).toBe(ATLAS.replace('hero.png', 'hero.ktx2').replace('pma: true\r\n', ''));
  });
  it('no duplica pma si ya estaba', () => {
    const out = rewriteAtlas(ATLAS, new Map(), new Map([['hero.png', true]]));
    expect(out).toBe(ATLAS.replace('pma: true\r\n', '').replace('size: 2048,2048\r\n', 'size: 2048,2048\r\npma: true\r\n'));
  });
});

