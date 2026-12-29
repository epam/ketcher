import { base64ToBytes } from '../base64ToBytes';
import { b64toBlob } from '../b64toBlob';

describe('base64ToBytes', () => {
  it('decodes base64 to bytes, including bytes above 0x7f', () => {
    expect(Array.from(base64ToBytes('AH+A/w=='))).toEqual([0, 127, 128, 255]);
  });

  it('throws on input that is not base64', () => {
    expect(() => base64ToBytes('not base64!')).toThrow();
  });
});

describe('b64toBlob', () => {
  it('keeps every byte when the data spans several slices', async () => {
    const blob = b64toBlob('AAECAwQFBgc=', 'application/octet-stream', 3);

    expect(blob.type).toBe('application/octet-stream');
    expect(Array.from(new Uint8Array(await blob.arrayBuffer()))).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7,
    ]);
  });
});
