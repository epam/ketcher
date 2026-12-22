import { CoreEditor } from '../Editor';
import type { Ketcher } from 'application/ketcher';
import type { Settings } from 'application/settings';

function getDescriptor(name: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    CoreEditor.prototype,
    name,
  );
  if (!descriptor?.value) {
    throw new Error(`No method found for ${name}`);
  }
  return descriptor.value;
}

function makeFakeThis() {
  const redrawAtomLabels = vi.fn();
  const redrawBonds = vi.fn();
  const redrawStereoFlags = vi.fn();
  return {
    fakeThis: {
      renderersContainer: { redrawAtomLabels, redrawBonds, redrawStereoFlags },
    },
    redrawAtomLabels,
    redrawBonds,
    redrawStereoFlags,
  };
}

function makeFakeKetcher() {
  let listener: ((settings: Settings) => void) | undefined;
  const onSettingsChanged = vi.fn();
  const unsubscribe = vi.fn();
  const ketcher: Partial<Ketcher> = {
    settingsService: {
      subscribe: (newListener) => {
        listener = newListener;
        return unsubscribe;
      },
    } as unknown as Ketcher['settingsService'],
    onSettingsChanged,
  };
  return {
    ketcher: ketcher as Ketcher,
    emit: (settings: Settings) => listener?.(settings),
    onSettingsChanged,
    unsubscribe,
  };
}

describe('CoreEditor.subscribeToSettingsChanges', () => {
  it('redraws atom labels, bonds, and stereo flags, then calls onSettingsChanged, on a settings change', () => {
    const { fakeThis, redrawAtomLabels, redrawBonds, redrawStereoFlags } =
      makeFakeThis();
    const { ketcher, emit, onSettingsChanged } = makeFakeKetcher();

    getDescriptor('subscribeToSettingsChanges').call(fakeThis, ketcher);
    const settings = {} as Settings;
    emit(settings);

    expect(redrawAtomLabels).toHaveBeenCalledTimes(1);
    expect(redrawBonds).toHaveBeenCalledTimes(1);
    expect(redrawStereoFlags).toHaveBeenCalledTimes(1);
    expect(onSettingsChanged).toHaveBeenCalledWith(settings);
  });

  it('does nothing when no ketcher instance is given', () => {
    const { fakeThis } = makeFakeThis();

    expect(() =>
      getDescriptor('subscribeToSettingsChanges').call(fakeThis, undefined),
    ).not.toThrow();
  });

  it('does nothing when the ketcher instance has no settings service', () => {
    const { fakeThis } = makeFakeThis();

    expect(() =>
      getDescriptor('subscribeToSettingsChanges').call(fakeThis, {
        settingsService: undefined,
      } as unknown as Ketcher),
    ).not.toThrow();
  });
});
