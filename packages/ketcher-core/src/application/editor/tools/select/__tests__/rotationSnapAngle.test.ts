import { type Mock } from 'vitest';
import { SelectBase } from '../SelectBase';
import { ketcherProvider } from 'application/ketcherProvider';

vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));

function getRotationSnapAngle(rotationStep: number | undefined) {
  (ketcherProvider.getKetcher as Mock).mockReturnValue({
    settingsService: { getSettings: () => ({ rotationStep }) },
  });
  const descriptor = Object.getOwnPropertyDescriptor(
    SelectBase.prototype,
    'getRotationSnapAngle',
  );
  if (!descriptor?.value) {
    throw new Error('No method found for getRotationSnapAngle');
  }
  return descriptor.value.call({ editor: { ketcherId: 'ketcher-id' } });
}

describe('SelectBase.getRotationSnapAngle', () => {
  it('uses the rotationStep setting when available', () => {
    expect(getRotationSnapAngle(30)).toBe(30);
  });

  it('falls back to the 15 degree default when rotationStep is undefined', () => {
    expect(getRotationSnapAngle(undefined)).toBe(15);
  });

  it('falls back to the default when no settings service is registered', () => {
    (ketcherProvider.getKetcher as Mock).mockImplementation(() => {
      throw new Error('no ketcher registered');
    });
    const descriptor = Object.getOwnPropertyDescriptor(
      SelectBase.prototype,
      'getRotationSnapAngle',
    );
    expect(
      descriptor?.value.call({ editor: { ketcherId: 'ketcher-id' } }),
    ).toBe(15);
  });
});
