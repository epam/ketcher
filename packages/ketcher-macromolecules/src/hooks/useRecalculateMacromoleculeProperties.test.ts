import { renderHook } from '@testing-library/react';
import { IndigoProvider } from 'ketcher-react';
import { ChainsCollection, ketcherProvider } from 'ketcher-core';
import {
  MolarMeasurementUnit,
  selectEditor,
  selectOligonucleotidesMeasurementUnit,
  selectOligonucleotidesValue,
  selectUnipositiveIonsMeasurementUnit,
  selectUnipositiveIonsValue,
} from 'state/common';
import { useAppDispatch, useAppSelector } from './stateHooks';
import { useRecalculateMacromoleculeProperties } from './useRecalculateMacromoleculeProperties';

vi.mock('./stateHooks', () => ({
  useAppDispatch: vi.fn(),
  useAppSelector: vi.fn(),
}));

vi.mock('ketcher-react', () => ({
  IndigoProvider: { getIndigo: vi.fn() },
}));

vi.mock('ketcher-core', () => ({
  ChainsCollection: { fromMonomers: vi.fn() },
  Chain: class {},
  getAllConnectedMonomersRecursively: vi.fn(() => []),
  ketcherProvider: { getKetcher: vi.fn() },
  KetcherLogger: { error: vi.fn() },
  KetSerializer: class {
    serialize() {
      return {};
    }
  },
  notifyRequestCompleted: vi.fn(),
  Struct: class {},
}));

const mockUseAppSelector = vi.mocked(useAppSelector);
const mockFromMonomers = vi.mocked(ChainsCollection.fromMonomers);
const mockGetKetcher = vi.mocked(ketcherProvider.getKetcher);

function makeEditor() {
  const fakeMonomer = {
    monomerItem: { props: { isMicromoleculeFragment: false } },
  };
  return {
    ketcherId: 'test-ketcher-id',
    drawingEntitiesManager: {
      filterSelection: () => ({
        hasDrawingEntities: false,
        monomers: new Map(),
      }),
      hasDrawingEntities: true,
      monomers: new Map([['m1', fakeMonomer]]),
    },
  };
}

function setUp(settings: Record<string, unknown> | undefined) {
  const editor = makeEditor();
  mockUseAppSelector.mockImplementation((selector) => {
    if (selector === selectEditor) return editor;
    if (selector === selectUnipositiveIonsMeasurementUnit)
      return MolarMeasurementUnit.milliMol;
    if (selector === selectOligonucleotidesMeasurementUnit)
      return MolarMeasurementUnit.milliMol;
    if (selector === selectUnipositiveIonsValue) return 1;
    if (selector === selectOligonucleotidesValue) return 1;
    return undefined;
  });
  mockFromMonomers.mockReturnValue({
    firstNode: undefined,
    chains: [],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any);
  mockGetKetcher.mockReturnValue({
    settingsService: { getSettings: () => settings },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any);

  const calculateMacromoleculeProperties = vi
    .fn()
    .mockResolvedValue({ properties: undefined });
  vi.mocked(IndigoProvider.getIndigo).mockReturnValue({
    calculateMacromoleculeProperties,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any);

  return calculateMacromoleculeProperties;
}

describe('useRecalculateMacromoleculeProperties', () => {
  beforeEach(() => {
    vi.mocked(useAppDispatch).mockReturnValue(vi.fn());
  });

  it('forwards every calculation setting to calculateMacromoleculeProperties', async () => {
    const calculateMacromoleculeProperties = setUp({
      'ignore-stereochemistry-errors': true,
      'mass-skip-error-on-pseudoatoms': true,
      'gross-formula-add-rsites': true,
      'gross-formula-add-isotopes': true,
      'valence-mode': 'standard',
      'aromatize-skip-superatoms': true,
    });

    const { result } = renderHook(() =>
      useRecalculateMacromoleculeProperties(),
    );
    await result.current();

    expect(calculateMacromoleculeProperties).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        'ignore-stereochemistry-errors': true,
        'mass-skip-error-on-pseudoatoms': true,
        'gross-formula-add-rsites': true,
        'gross-formula-add-isotopes': true,
        'valence-mode': 'standard',
        'aromatize-skip-superatoms': true,
      }),
    );
  });

  it('forwards undefined settings as-is when no settings service is available', async () => {
    const calculateMacromoleculeProperties = setUp(undefined);

    const { result } = renderHook(() =>
      useRecalculateMacromoleculeProperties(),
    );
    await result.current();

    expect(calculateMacromoleculeProperties).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        'ignore-stereochemistry-errors': undefined,
        'mass-skip-error-on-pseudoatoms': undefined,
        'gross-formula-add-rsites': undefined,
        'gross-formula-add-isotopes': undefined,
        'valence-mode': undefined,
        'aromatize-skip-superatoms': undefined,
      }),
    );
  });
});
