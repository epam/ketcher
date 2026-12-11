import { vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  IKetMonomerGroupTemplate,
  KetMonomerGroupTemplateClass,
  KetTemplateType,
} from 'ketcher-core';
import { getPresets } from 'helpers';
import { selectEditor } from 'state/common';
import { selectDefaultRnaPresets } from 'state/library';
import { useAppDispatch, useAppSelector } from './stateHooks';
import useSetRnaPresets from './useSetRnaPresets';

vi.mock('./stateHooks', () => ({
  useAppDispatch: vi.fn(),
  useAppSelector: vi.fn(),
}));

vi.mock('helpers', async () => ({
  ...(await vi.importActual<typeof import('helpers')>('helpers')),
  getPresets: vi.fn(() => []),
}));

vi.mock('helpers/manipulateCachedRnaPresets', () => ({
  getCachedCustomRnaPresets: vi.fn(() => null),
  setCachedCustomRnaPreset: vi.fn(),
}));

const mockUseAppSelector = vi.mocked(useAppSelector);
const mockGetPresets = vi.mocked(getPresets);

const createPreset = (
  name: string,
  hidden?: boolean,
): IKetMonomerGroupTemplate => ({
  type: KetTemplateType.MONOMER_GROUP_TEMPLATE,
  id: name,
  name,
  class: KetMonomerGroupTemplateClass.RNA,
  templates: [],
  ...(hidden ? { hidden } : {}),
});

const visiblePreset = createPreset('MOE(A)P');
const hiddenPreset = createPreset('dR(A)P', true);

const renderWithPresets = (
  storePresets: IKetMonomerGroupTemplate[],
  libraryPresets: IKetMonomerGroupTemplate[],
) => {
  const editor = {
    monomersLibrary: [],
    defaultRnaPresetsLibraryItems: libraryPresets,
  };
  mockUseAppSelector.mockImplementation((selector) => {
    if (selector === selectEditor) return editor;
    if (selector === selectDefaultRnaPresets) return storePresets;
    return undefined;
  });

  renderHook(() => useSetRnaPresets());
};

describe('useSetRnaPresets', () => {
  beforeEach(() => {
    vi.mocked(useAppDispatch).mockReturnValue(vi.fn());
    mockGetPresets.mockClear();
  });

  it('does not show hidden presets from the library', () => {
    renderWithPresets([], [visiblePreset, hiddenPreset]);

    expect(mockGetPresets).toHaveBeenCalledWith(
      [],
      [visiblePreset],
      true,
      undefined,
    );
  });

  it('does not show hidden presets from the store', () => {
    renderWithPresets([visiblePreset, hiddenPreset], []);

    expect(mockGetPresets).toHaveBeenCalledWith(
      [],
      [visiblePreset],
      true,
      undefined,
    );
  });
});
