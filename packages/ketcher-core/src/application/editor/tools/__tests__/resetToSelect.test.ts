import { type Mock } from 'vitest';
import { SettingsManager } from 'utilities';
import { ketcherProvider } from 'application/ketcherProvider';

vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));

function getShouldResetToSelect(resetToSelect: boolean | 'paste' | undefined) {
  (ketcherProvider.getKetcher as Mock).mockReturnValue({
    settingsService: { getSettings: () => ({ resetToSelect }) },
  });
  return SettingsManager.shouldResetToSelect(() => 'ketcher-id');
}

describe('SettingsManager.shouldResetToSelect', () => {
  it('resets after placement when resetToSelect is true', () => {
    expect(getShouldResetToSelect(true)).toBe(true);
  });

  it('does not reset when resetToSelect is false', () => {
    expect(getShouldResetToSelect(false)).toBe(false);
  });

  it('does not reset when resetToSelect is paste (placement is not a paste action)', () => {
    expect(getShouldResetToSelect('paste')).toBe(false);
  });

  it('does not reset when no settings service is registered', () => {
    (ketcherProvider.getKetcher as Mock).mockImplementation(() => {
      throw new Error('no ketcher registered');
    });
    expect(SettingsManager.shouldResetToSelect(() => 'ketcher-id')).toBe(false);
  });
});
