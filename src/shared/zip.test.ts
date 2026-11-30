import { describe, expect, it } from 'vitest';
import { crc32, makeZip } from './zip';

describe('zip', () => {
  it('crc32 coincide con el valor de referencia', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('genera cabeceras y tamaño correctos', async () => {
    const data = new TextEncoder().encode('hola');
    const blob = makeZip([{ path: 'a/b.txt', data }]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // local (30 + 7 + 4) + central (46 + 7) + fin (22)
    expect(bytes.length).toBe(41 + 53 + 22);
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
  });
});
