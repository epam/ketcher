import type { StructService } from 'domain/services';
import type { FormatterFactory } from 'application/formatters';
import type { Editor } from 'application/editor';
import { Ketcher } from 'application/ketcher';

function createKetcher() {
  const generateImageAsBase64 = vi.fn().mockResolvedValue(btoa('image'));
  const ketcher = new Ketcher(
    { generateImageAsBase64 } as unknown as StructService,
    {} as FormatterFactory,
  );
  ketcher.addEditor({
    serverSettings: { 'image-resolution': '600' },
  } as unknown as Editor);
  return { ketcher, generateImageAsBase64 };
}

describe('Ketcher.generateImage', () => {
  it('gives a PDF its size on paper', async () => {
    const { ketcher, generateImageAsBase64 } = createKetcher();

    const image = await ketcher.generateImage('ket', { outputFormat: 'pdf' });

    expect(image.type).toBe('application/pdf');
    expect(generateImageAsBase64).toHaveBeenCalledWith(
      'ket',
      expect.objectContaining({
        outputFormat: 'pdf',
        'image-resolution': '72',
      }),
    );
  });

  it('keeps the resolution of the settings for a PNG', async () => {
    const { ketcher, generateImageAsBase64 } = createKetcher();

    const image = await ketcher.generateImage('ket');

    expect(image.type).toBe('image/png');
    expect(generateImageAsBase64).toHaveBeenCalledWith(
      'ket',
      expect.objectContaining({
        outputFormat: 'png',
        'image-resolution': '600',
      }),
    );
  });
});
