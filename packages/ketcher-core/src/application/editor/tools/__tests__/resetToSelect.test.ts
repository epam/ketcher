import { type Mock } from 'vitest';
import { shouldResetToSelect } from 'application/liveSettings';
import { ketcherProvider } from 'application/ketcherProvider';

vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));

function getShouldResetToSelect(resetToSelect: boolean | 'paste' | undefined) {
  (ketcherProvider.getKetcher as Mock).mockReturnValue({
    settingsService: { getSettings: () => ({ resetToSelect }) },
  });
  return shouldResetToSelect(() => 'ketcher-id');
}

describe('shouldResetToSelect', () => {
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
    expect(shouldResetToSelect(() => 'ketcher-id')).toBe(false);
  });
});
