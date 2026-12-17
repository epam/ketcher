import { type Mock } from 'vitest';
import { MonomerTool } from '../Monomer';
import { RnaPresetTool } from '../RnaPreset';
import { ketcherProvider } from 'application/ketcherProvider';

vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));

function getShouldResetToSelect(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Tool: any,
  resetToSelect: boolean | 'paste' | undefined,
) {
  (ketcherProvider.getKetcher as Mock).mockReturnValue({
    settingsService: { getSettings: () => ({ resetToSelect }) },
  });
  const descriptor = Object.getOwnPropertyDescriptor(
    Tool.prototype,
    'shouldResetToSelect',
  );
  if (!descriptor?.value) {
    throw new Error('No method found for shouldResetToSelect');
  }
  return descriptor.value.call({ editor: { ketcherId: 'ketcher-id' } });
}

describe.each([
  ['MonomerTool', MonomerTool],
  ['RnaPresetTool', RnaPresetTool],
])('%s.shouldResetToSelect', (_name, Tool) => {
  it('resets after placement when resetToSelect is true', () => {
    expect(getShouldResetToSelect(Tool, true)).toBe(true);
  });

  it('does not reset when resetToSelect is false', () => {
    expect(getShouldResetToSelect(Tool, false)).toBe(false);
  });

  it('does not reset when resetToSelect is paste (placement is not a paste action)', () => {
    expect(getShouldResetToSelect(Tool, 'paste')).toBe(false);
  });

  it('does not reset when no settings service is registered', () => {
    (ketcherProvider.getKetcher as Mock).mockImplementation(() => {
      throw new Error('no ketcher registered');
    });
    const descriptor = Object.getOwnPropertyDescriptor(
      Tool.prototype,
      'shouldResetToSelect',
    );
    expect(
      descriptor?.value.call({ editor: { ketcherId: 'ketcher-id' } }),
    ).toBe(false);
  });
});
