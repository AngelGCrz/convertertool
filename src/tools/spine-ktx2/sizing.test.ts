import { describe, expect, it } from 'vitest';
import { targetSize } from './sizing';

describe('targetSize', () => {
  it('deja igual lo que ya cabe', () => {
    expect(targetSize(2048, 1024, 2048, 2048)).toEqual({ w: 2048, h: 1024 });
  });
  it('divide entre 2 hasta caber', () => {
    expect(targetSize(4096, 4096, 2048, 2048)).toEqual({ w: 2048, h: 2048 });
    expect(targetSize(4096, 2048, 1024, 1024)).toEqual({ w: 1024, h: 512 });
  });
  it('respeta ancho y alto por separado', () => {
    expect(targetSize(4096, 4096, 4096, 1024)).toEqual({ w: 1024, h: 1024 });
    expect(targetSize(2048, 512, 1024, 8192)).toEqual({ w: 1024, h: 256 });
  });
  it('rechaza medidas impares al reducir', () => {
    expect(targetSize(4097, 2048, 2048, 2048)).toBeNull();
  });
  it('rechaza resultados que no son múltiplo de 4', () => {
    expect(targetSize(102, 100, 2048, 2048)).toBeNull();
    expect(targetSize(4100, 4100, 2048, 2048)).toBeNull(); // 2050 no es múltiplo de 4
  });
});
