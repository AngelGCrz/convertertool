import { describe, expect, it } from 'vitest';
import type { FileEntry } from '@/shared/files';
import type { SpineAnim } from '@/shared/spine/types';
import { classifyImages } from './classify';

const e = (path: string): FileEntry => ({ path, file: new File([], path.split('/').pop()!) });

describe('classifyImages', () => {
  it('agrupa fotogramas numerados en orden numérico', () => {
    const r = classifyImages([e('fx/boom_10.png'), e('fx/boom_2.png'), e('fx/boom_1.png')], []);
    expect(r.sequences).toHaveLength(1);
    expect(r.sequences[0]!.name).toBe('boom');
    expect(r.sequences[0]!.frames.map((f) => f.path)).toEqual(['fx/boom_1.png', 'fx/boom_2.png', 'fx/boom_10.png']);
    expect(r.images).toEqual([]);
  });
  it('separa por carpeta y extensión', () => {
    const r = classifyImages([e('a/f1.png'), e('a/f2.png'), e('b/f1.png'), e('a/f1.ktx2')], []);
    expect(r.sequences.map((s) => `${s.dir}:${s.ext}:${s.frames.length}`)).toEqual(['a:png:2']);
    expect(r.images.map((i) => i.path)).toEqual(['a/f1.ktx2', 'b/f1.png']);
  });
  it('las imágenes sin número son sueltas', () => {
    const r = classifyImages([e('logo.png'), e('fondo.webp')], []);
    expect(r.images.map((i) => i.path)).toEqual(['fondo.webp', 'logo.png']);
  });
  it('ignora las páginas de los .atlas', () => {
    const anim = { dir: 'hero', pages: [{ name: 'hero.png' }, { name: 'hero2.png' }] } as unknown as SpineAnim;
    const r = classifyImages([e('hero/hero.png'), e('hero/hero2.png'), e('hero/icon.png')], [anim]);
    expect(r.sequences).toEqual([]);
    expect(r.images.map((i) => i.path)).toEqual(['hero/icon.png']);
  });
  it('fotogramas solo con número usan el nombre de la carpeta', () => {
    const r = classifyImages([e('explosion/0001.webp'), e('explosion/0002.webp')], []);
    expect(r.sequences[0]!.name).toBe('explosion');
  });
});
