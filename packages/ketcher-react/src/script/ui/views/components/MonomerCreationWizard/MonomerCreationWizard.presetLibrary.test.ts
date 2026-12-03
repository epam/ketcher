import {
  CUSTOM_PRESETS,
  FAVORITE_ITEMS_UNIQUE_KEYS,
  KETCHER_SAVED_SETTINGS_KEY,
  KetMonomerClass,
  KetMonomerGroupTemplateClass,
  KetTemplateType,
  SettingsManager,
  Struct,
  provideEditorInstance,
  type CoreEditor,
  type IKetMonomerGroupTemplate,
  type IKetMacromoleculesContent,
  type IKetMonomerTemplate,
  type Ketcher,
  type RnaPresetLibraryUpdate,
} from 'ketcher-core';
import { saveLibraryPreset } from './MonomerCreationWizard.library';
import type { PreparedRnaPresetSave } from './MonomerCreationWizard.presetSave';

vi.mock('ketcher-core', async () => ({
  ...(await vi.importActual<typeof import('ketcher-core')>('ketcher-core')),
  provideEditorInstance: vi.fn(),
}));

describe('RNA preset save publication', () => {
  const group: IKetMonomerGroupTemplate = {
    type: KetTemplateType.MONOMER_GROUP_TEMPLATE,
    class: KetMonomerGroupTemplateClass.RNA,
    id: 'version',
    name: 'Custom',
    templates: [],
  };
  const update: RnaPresetLibraryUpdate = {
    data: JSON.stringify({
      root: { templates: [{ $ref: 'monomerGroupTemplate-version' }] },
      'monomerGroupTemplate-version': group,
    }),
    presetContext: {
      mode: 'create',
      presetRef: 'monomerGroupTemplate-version',
    },
  };
  const library: IKetMacromoleculesContent = JSON.parse(
    JSON.stringify({
      root: {
        nodes: [],
        connections: [],
        templates: [{ $ref: 'monomerGroupTemplate-version' }],
      },
      'monomerGroupTemplate-version': group,
    }),
  );
  const createPrepared = (): PreparedRnaPresetSave => ({
    components: new Map(),
    struct: new Struct(),
    wizardAtomIdMap: new Map(),
    targets: [],
    updates: [update],
  });
  const conversion =
    vi.fn<(ket: string, options: { format: string }) => Promise<string>>();
  const dispatch = vi.fn();
  const published: RnaPresetLibraryUpdate[] = [];
  const publish = vi.fn<CoreEditor['updateRnaPresetLibrary']>();
  const ketcher = {
    ensureMonomersLibraryDataInSdfFormat: conversion,
    libraryUpdateEvent: { dispatch },
  } as unknown as Ketcher;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    published.length = 0;
    for (const ref of Object.keys(library)) delete library[ref];
    library.root = {
      nodes: [],
      connections: [],
      templates: [{ $ref: 'monomerGroupTemplate-version' }],
    };
    library['monomerGroupTemplate-version'] = { ...group };
    conversion.mockResolvedValue('sdf');
    publish.mockImplementation((updates, persist) => {
      persist?.();
      published.push(...updates);
    });
    vi.spyOn(
      SettingsManager,
      'persistMonomerLibraryUpdates',
      'get',
    ).mockReturnValue(true);
    vi.mocked(provideEditorInstance).mockReturnValue({
      monomersLibraryParsedJson: library,
      updateRnaPresetLibrary: publish,
    } as unknown as CoreEditor);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('persists the scoped update batch and publishes it once after conversion', async () => {
    localStorage.setItem(
      KETCHER_SAVED_SETTINGS_KEY,
      JSON.stringify({ monomerLibraryUpdates: ['existing'] }),
    );
    await saveLibraryPreset(ketcher, createPrepared());

    expect(published).toEqual([update]);
    expect(SettingsManager.getSettings().monomerLibraryUpdates).toEqual([
      'existing',
      JSON.stringify({ presetUpdates: [update] }),
    ]);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith('sdf');
  });

  it('does not publish a preset if another edit changes the journal after validation', async () => {
    const concurrentJournal = ['ordinary monomer edit'];
    publish.mockImplementationOnce((updates, persist) => {
      SettingsManager.monomerLibraryUpdates = concurrentJournal;
      persist?.();
      published.push(...updates);
    });

    await expect(saveLibraryPreset(ketcher, createPrepared())).rejects.toThrow(
      'The monomer library changed while the RNA preset was being saved.',
    );

    expect(SettingsManager.monomerLibraryUpdates).toEqual(concurrentJournal);
    expect(published).toEqual([]);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it.each(['rejected', 'empty'] as const)(
    'preserves the library and storage when conversion is %s',
    async (result) => {
      localStorage.setItem(KETCHER_SAVED_SETTINGS_KEY, '{"marker":"original"}');
      if (result === 'rejected')
        conversion.mockRejectedValueOnce(new Error('Conversion failed'));
      else conversion.mockResolvedValueOnce('   ');

      await expect(
        saveLibraryPreset(ketcher, createPrepared()),
      ).rejects.toThrow(
        result === 'rejected' ? 'Conversion failed' : 'Unable to convert',
      );

      expect(published).toEqual([]);
      expect(publish).not.toHaveBeenCalled();
      expect(dispatch).not.toHaveBeenCalled();
      expect(localStorage.getItem(KETCHER_SAVED_SETTINGS_KEY)).toBe(
        '{"marker":"original"}',
      );
    },
  );

  it('rejects an original version changed while conversion was pending', async () => {
    let finishConversion: (value: string) => void = () => undefined;
    conversion.mockReturnValueOnce(
      new Promise((resolve) => {
        finishConversion = resolve;
      }),
    );
    const prepared = createPrepared();
    prepared.source = {
      ref: 'monomerGroupTemplate-version',
      definitions: {
        'monomerGroupTemplate-version': { ...group },
      },
    };
    const saving = saveLibraryPreset(ketcher, prepared);
    library['monomerGroupTemplate-version'] = { ...group, name: 'Concurrent' };
    finishConversion('sdf');

    await expect(saving).rejects.toThrow(
      'The original RNA preset has changed.',
    );
    expect(published).toEqual([]);
    expect(dispatch).not.toHaveBeenCalled();
    expect(localStorage.getItem(KETCHER_SAVED_SETTINGS_KEY)).toBeNull();
  });

  it('restores the cache without changing favorites if settings persistence fails', async () => {
    const cachedPreset = { name: 'Legacy', templates: [], favorite: true };
    const cached = JSON.stringify([
      cachedPreset,
      { name: 'Unrelated', templates: [], favorite: false },
    ]);
    const favorites = JSON.stringify(['unrelated_RNA']);
    const settings = JSON.stringify({ monomerLibraryUpdates: ['existing'] });
    localStorage.setItem(CUSTOM_PRESETS, cached);
    localStorage.setItem(FAVORITE_ITEMS_UNIQUE_KEYS, favorites);
    localStorage.setItem(KETCHER_SAVED_SETTINGS_KEY, settings);
    const storage = globalThis.localStorage;
    vi.stubGlobal('localStorage', {
      getItem: storage.getItem.bind(storage),
      removeItem: storage.removeItem.bind(storage),
      setItem(key: string, value: string) {
        if (key === KETCHER_SAVED_SETTINGS_KEY) throw new Error('Storage full');
        storage.setItem(key, value);
      },
    });
    const prepared = createPrepared();
    prepared.normalizedSource = { cachedPreset, id: 'legacy-version' };

    await expect(saveLibraryPreset(ketcher, prepared)).rejects.toThrow(
      'Storage full',
    );

    expect(localStorage.getItem(CUSTOM_PRESETS)).toBe(cached);
    expect(localStorage.getItem(FAVORITE_ITEMS_UNIQUE_KEYS)).toBe(favorites);
    expect(localStorage.getItem(KETCHER_SAVED_SETTINGS_KEY)).toBe(settings);
    expect(published).toEqual([]);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it.each(['changed', 'deleted', 'duplicated'] as const)(
    'revalidates a read-only cached source %s during conversion',
    async (change) => {
      const cachedPreset = { name: 'Legacy', templates: [], favorite: true };
      localStorage.setItem(CUSTOM_PRESETS, JSON.stringify([cachedPreset]));
      const favorites = JSON.stringify(['existing_RNA']);
      localStorage.setItem(FAVORITE_ITEMS_UNIQUE_KEYS, favorites);
      let finishConversion: (value: string) => void = () => undefined;
      conversion.mockReturnValueOnce(
        new Promise((resolve) => {
          finishConversion = resolve;
        }),
      );
      const prepared = createPrepared();
      prepared.normalizedSource = { cachedPreset };
      const saving = saveLibraryPreset(ketcher, prepared);
      const concurrentCache = JSON.stringify(
        change === 'deleted'
          ? []
          : change === 'duplicated'
            ? [cachedPreset, cachedPreset]
            : [{ ...cachedPreset, favorite: false }],
      );
      localStorage.setItem(CUSTOM_PRESETS, concurrentCache);
      finishConversion('sdf');

      await expect(saving).rejects.toThrow(
        'The original cached RNA preset has changed.',
      );
      expect(localStorage.getItem(CUSTOM_PRESETS)).toBe(concurrentCache);
      expect(localStorage.getItem(FAVORITE_ITEMS_UNIQUE_KEYS)).toBe(favorites);
      expect(localStorage.getItem(KETCHER_SAVED_SETTINGS_KEY)).toBeNull();
      expect(published).toEqual([]);
      expect(dispatch).not.toHaveBeenCalled();
    },
  );

  it.each(['group', 'root reference', 'component'] as const)(
    'rejects a cache-only source when its canonical %s changes during conversion',
    async (change) => {
      const component: IKetMonomerTemplate = {
        type: KetTemplateType.MONOMER_TEMPLATE,
        id: 'sugar',
        class: KetMonomerClass.Sugar,
        alias: 'R',
        naturalAnalogShort: 'R',
        root: { nodes: [] },
        atoms: [{ label: 'C', location: [0, 0, 0] }],
        bonds: [],
      };
      library['monomerTemplate-sugar'] = component;
      let finishConversion: (value: string) => void = () => undefined;
      conversion.mockReturnValueOnce(
        new Promise((resolve) => {
          finishConversion = resolve;
        }),
      );
      const prepared = createPrepared();
      const sourceRef = 'monomerGroupTemplate-legacy';
      prepared.source = {
        ref: sourceRef,
        definitions: { 'monomerTemplate-sugar': { ...component } },
      };
      const saving = saveLibraryPreset(ketcher, prepared);
      if (change === 'group') library[sourceRef] = { ...group, id: 'legacy' };
      if (change === 'root reference')
        library.root.templates.push({ $ref: sourceRef });
      if (change === 'component')
        library['monomerTemplate-sugar'] = { ...component, alias: 'Changed' };
      finishConversion('sdf');

      await expect(saving).rejects.toThrow(
        'The original RNA preset has changed.',
      );
      expect(localStorage.getItem(KETCHER_SAVED_SETTINGS_KEY)).toBeNull();
      expect(published).toEqual([]);
      expect(dispatch).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, 'stable-source-id'])(
    'persists a new version with optional source ID %s without migrating favorites',
    async (id) => {
      const cachedPreset = { name: 'Legacy', templates: [], favorite: true };
      const unrelated = { name: 'Unrelated', templates: [], favorite: false };
      const cached = JSON.stringify([cachedPreset, unrelated]);
      const favorites = JSON.stringify(['existing_RNA']);
      localStorage.setItem(CUSTOM_PRESETS, cached);
      localStorage.setItem(FAVORITE_ITEMS_UNIQUE_KEYS, favorites);
      const prepared = createPrepared();
      prepared.normalizedSource = { cachedPreset, ...(id ? { id } : {}) };

      await saveLibraryPreset(ketcher, prepared);

      expect(localStorage.getItem(CUSTOM_PRESETS)).toBe(
        id ? JSON.stringify([{ ...cachedPreset, id }, unrelated]) : cached,
      );
      expect(localStorage.getItem(FAVORITE_ITEMS_UNIQUE_KEYS)).toBe(favorites);
      expect(SettingsManager.getSettings().monomerLibraryUpdates).toEqual([
        JSON.stringify({ presetUpdates: [update] }),
      ]);
      expect(published).toEqual([update]);
      expect(dispatch).toHaveBeenCalledTimes(1);
    },
  );

  it('shares one pending save and rejects a different concurrent result', async () => {
    let finishConversion: (value: string) => void = () => undefined;
    conversion.mockReturnValueOnce(
      new Promise((resolve) => {
        finishConversion = resolve;
      }),
    );
    const prepared = createPrepared();
    const first = saveLibraryPreset(ketcher, prepared);
    const repeated = saveLibraryPreset(ketcher, prepared);
    expect(repeated).toBe(first);
    await expect(saveLibraryPreset(ketcher, createPrepared())).rejects.toThrow(
      'An RNA preset save is already in progress.',
    );
    finishConversion('sdf');
    await first;

    expect(conversion).toHaveBeenCalledTimes(1);
    expect(published).toEqual([update]);
    expect(dispatch).toHaveBeenCalledTimes(1);
    await saveLibraryPreset(ketcher, createPrepared());
    expect(published).toEqual([update, update]);
  });
});
