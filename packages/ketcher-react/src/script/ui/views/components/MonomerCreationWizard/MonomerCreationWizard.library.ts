import {
  CUSTOM_PRESETS,
  type CoreEditor,
  getMonomerTemplateReferenceFromMonomerItem,
  type IKetMonomerGroupTemplate,
  type IKetMonomerTemplate,
  type IKetTemplateConnection,
  type IRnaLabeledPreset,
  isAmbiguousMonomerLibraryItem,
  KETCHER_SAVED_SETTINGS_KEY,
  KetcherLogger,
  type Ketcher,
  KetTemplateType,
  type MonomerItemType,
  type RnaPresetCreationWizardRequest,
  provideEditorInstance,
  SettingsManager,
} from 'ketcher-core';
import { cloneDeep, isEqual } from 'lodash';
import type { FinishNewMonomersCreationData } from '../../../../editor/Editor';
import { getMonomerPropertyVisibility } from './MonomerCreationWizardFields.utils';
import type { PreparedRnaPresetSave } from './MonomerCreationWizard.presetSave';

const pendingPresetSaves = new WeakMap<
  Ketcher,
  { prepared: PreparedRnaPresetSave; promise: Promise<void> }
>();

type CachedPreset = IRnaLabeledPreset & { name: string };

const isCachedPreset = (value: unknown): value is CachedPreset =>
  typeof value === 'object' &&
  value !== null &&
  'name' in value &&
  typeof value.name === 'string' &&
  (!('id' in value) || typeof value.id === 'string') &&
  (!('favorite' in value) || typeof value.favorite === 'boolean') &&
  'templates' in value &&
  Array.isArray(value.templates) &&
  value.templates.every(
    (ref: unknown) =>
      typeof ref === 'object' &&
      ref !== null &&
      '$ref' in ref &&
      typeof ref.$ref === 'string',
  );

const readCachedPresets = (): CachedPreset[] => {
  const value: unknown = JSON.parse(
    localStorage.getItem(CUSTOM_PRESETS) ?? '[]',
  );
  if (!Array.isArray(value) || !value.every(isCachedPreset)) {
    throw new Error('The cached RNA presets are invalid.');
  }
  return value;
};

export const normalizePresetConnections = (
  connections: readonly IKetTemplateConnection[],
) =>
  connections
    .map(({ connectionType, endpoint1, endpoint2 }) =>
      JSON.stringify({
        connectionType,
        endpoints: [endpoint1, endpoint2]
          .map(
            ({ templateId, attachmentPointId }) =>
              `${templateId}:${attachmentPointId}`,
          )
          .sort(),
      }),
    )
    .sort();

export const getCachedRnaPresetSource = (
  request: RnaPresetCreationWizardRequest,
  group: IKetMonomerGroupTemplate,
) => {
  if (!request.sourcePreset) {
    throw new Error('The original RNA preset is no longer available.');
  }
  const identity = request.sourcePreset.id;
  const matches = readCachedPresets().filter((preset) =>
    preset.id ? preset.id === identity : identity === `name:${preset.name}`,
  );
  const cached = matches[0];
  if (
    matches.length !== 1 ||
    !cached ||
    cached.name !== group.name ||
    !isEqual(
      new Set(cached.templates.map(({ $ref }) => $ref)),
      new Set(group.templates.map(({ $ref }) => $ref)),
    ) ||
    !isEqual(cached.idtAliases, group.idtAliases) ||
    cached.aliasAxoLabs !== group.aliasAxoLabs ||
    (cached.connections &&
      !isEqual(
        normalizePresetConnections(cached.connections),
        normalizePresetConnections(group.connections ?? []),
      )) ||
    (cached.phosphatePosition &&
      cached.phosphatePosition !== request.initialValues.phosphatePosition)
  ) {
    throw new Error('The original cached RNA preset has changed.');
  }
  return cloneDeep(cached);
};

const persistPresetSave = (
  editor: CoreEditor,
  prepared: PreparedRnaPresetSave,
  journalAtValidation: readonly string[] | undefined,
) => {
  if (prepared.source) {
    const library = editor.monomersLibraryParsedJson;
    const { ref, definitions } = prepared.source;
    if (
      !library ||
      !isEqual(library[ref], definitions[ref]) ||
      (!definitions[ref] &&
        library.root.templates.some(({ $ref }) => $ref === ref)) ||
      Object.entries(definitions).some(
        ([ref, template]) => !isEqual(library[ref], template),
      )
    ) {
      throw new Error('The original RNA preset has changed.');
    }
  }
  const writes = new Map<string, string>();
  let persistedUpdates: string[] | undefined;
  if (prepared.normalizedSource) {
    const { cachedPreset, id } = prepared.normalizedSource;
    const cached = readCachedPresets();
    const matches = cached.flatMap((preset, index) =>
      (
        cachedPreset.id
          ? preset.id === cachedPreset.id
          : !preset.id && preset.name === cachedPreset.name
      )
        ? [index]
        : [],
    );
    const index = matches[0];
    if (
      matches.length !== 1 ||
      index === undefined ||
      !isEqual(cached[index], cachedPreset)
    ) {
      throw new Error('The original cached RNA preset has changed.');
    }
    if (id) {
      cached[index] = { ...cached[index], id };
      writes.set(CUSTOM_PRESETS, JSON.stringify(cached));
    }
  }
  if (journalAtValidation !== undefined) {
    const settings = SettingsManager.getSettings();
    const journal = settings.monomerLibraryUpdates ?? [];
    SettingsManager.assertMonomerLibraryJournalCurrent(journal);
    if (!isEqual(journal, journalAtValidation)) {
      throw new Error(
        'The monomer library changed while the RNA preset was being saved. Reload the editor and try again.',
      );
    }
    persistedUpdates = [
      ...journal,
      JSON.stringify({ presetUpdates: prepared.updates }),
    ];
    writes.set(
      KETCHER_SAVED_SETTINGS_KEY,
      JSON.stringify({
        ...settings,
        monomerLibraryUpdates: persistedUpdates,
      }),
    );
  }
  const previous = new Map(
    [...writes.keys()].map((key) => [key, localStorage.getItem(key)]),
  );
  const written: string[] = [];
  try {
    writes.forEach((value, key) => {
      localStorage.setItem(key, value);
      written.push(key);
    });
  } catch (error) {
    written.reverse().forEach((key) => {
      const value = previous.get(key);
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    });
    throw error;
  }
  if (
    persistedUpdates &&
    SettingsManager.appliedMonomerLibraryUpdates !== undefined
  ) {
    SettingsManager.appliedMonomerLibraryUpdates = persistedUpdates;
  }
};

export const saveLibraryPreset = (
  ketcher: Ketcher,
  prepared: PreparedRnaPresetSave,
  completeCanvas?: (
    publish: (applyCanvas: () => void) => void,
  ) => Promise<void>,
): Promise<void> => {
  const pending = pendingPresetSaves.get(ketcher);
  if (pending) {
    return pending.prepared === prepared
      ? pending.promise
      : Promise.reject(new Error('An RNA preset save is already in progress.'));
  }
  const editor = provideEditorInstance(ketcher.id);
  const promise = (async () => {
    if (!editor)
      throw new Error('The RNA preset editor is no longer available.');
    const combined = { root: { templates: [] as { $ref: string }[] } };
    const newPresetCodes = new Set<string>();
    prepared.updates.forEach(({ data, presetContext }) => {
      const { root, ...definitions } = JSON.parse(
        typeof data === 'string' ? data : JSON.stringify(data),
      );
      const group: IKetMonomerGroupTemplate =
        definitions[presetContext.presetRef];
      const retainsSourceCode =
        (presetContext.mode === 'all' || presetContext.mode === 'library') &&
        group.name === presetContext.sourcePreset?.name;
      if (!retainsSourceCode) newPresetCodes.add(group.name);
      Object.assign(combined, definitions);
      combined.root.templates.push(...root.templates);
    });
    combined.root.templates = [
      ...new Map(
        combined.root.templates.map((ref) => [ref.$ref, ref]),
      ).values(),
    ];
    const sdf = await ketcher.ensureMonomersLibraryDataInSdfFormat(
      JSON.stringify(combined),
      { format: 'ket' },
    );
    if (!sdf.trim())
      throw new Error('Unable to convert the RNA preset library update.');
    const publish = (applyCanvas: () => void) => {
      if (provideEditorInstance(ketcher.id) !== editor)
        throw new Error('The RNA preset editor is no longer available.');
      const journalAtValidation = SettingsManager.persistMonomerLibraryUpdates
        ? SettingsManager.monomerLibraryUpdates
        : undefined;
      if (journalAtValidation !== undefined) {
        SettingsManager.assertMonomerLibraryJournalCurrent(journalAtValidation);
      }
      if (
        newPresetCodes.size &&
        readCachedPresets().some((preset) => newPresetCodes.has(preset.name))
      ) {
        throw new Error('An RNA preset with this code already exists.');
      }
      editor.updateRnaPresetLibrary(prepared.updates, () => {
        applyCanvas();
        persistPresetSave(editor, prepared, journalAtValidation);
      });
    };
    await SettingsManager.withMonomerLibraryLock(async () => {
      if (completeCanvas) await completeCanvas(publish);
      else publish(() => undefined);
    });
    try {
      ketcher.libraryUpdateEvent.dispatch(sdf);
    } catch (error) {
      KetcherLogger.error('Unable to notify the saved RNA preset', error);
    }
  })();
  pendingPresetSaves.set(ketcher, { prepared, promise });
  void promise
    .finally(() => pendingPresetSaves.delete(ketcher))
    .catch(() => undefined);
  return promise;
};

export const saveLibraryMonomer = async (
  ketcher: Ketcher,
  data: Pick<FinishNewMonomersCreationData, 'monomerTemplate' | 'monomerRef'>,
  original?: MonomerItemType,
) => {
  const editor = provideEditorInstance();
  const editedRef = original
    ? getMonomerTemplateReferenceFromMonomerItem(original)
    : undefined;
  const editedTemplate = editedRef
    ? editor.monomersLibraryParsedJson?.[editedRef]
    : undefined;
  if (editedRef && editedTemplate?.type !== KetTemplateType.MONOMER_TEMPLATE) {
    throw new Error('The original monomer is no longer available for editing.');
  }
  const editedMonomerTemplate = editedTemplate as
    IKetMonomerTemplate | undefined;
  const { root: _root, ...createdTemplate } = data.monomerTemplate;

  /*
   * The type and the code together identify a monomer. Keeping both means the
   * user edited that library entry, so the new version supersedes it. Changing
   * either one makes a distinct monomer, which is added to the library while
   * the original stays visible and usable — including its identity, its id and
   * the properties (aliases) that have no control in the attributes panel.
   */
  const shouldSupersedeOriginal =
    Boolean(editedMonomerTemplate) &&
    createdTemplate.class === editedMonomerTemplate?.class &&
    createdTemplate.alias === editedMonomerTemplate?.alias;
  const originalMonomerTemplate = shouldSupersedeOriginal
    ? editedMonomerTemplate
    : undefined;
  const originalRef = shouldSupersedeOriginal ? editedRef : undefined;

  const template = {
    ...originalMonomerTemplate,
    ...createdTemplate,
    ...(originalMonomerTemplate ? { id: originalMonomerTemplate.id } : {}),
  };
  if (originalMonomerTemplate) {
    const { displayHelmAlias, displayBilnAlias } = getMonomerPropertyVisibility(
      template.class,
    );
    if (!displayHelmAlias)
      template.aliasHELM = originalMonomerTemplate.aliasHELM;
    if (!displayBilnAlias)
      template.aliasBILN = originalMonomerTemplate.aliasBILN;
  } else {
    /*
     * Saving as a new entry keeps the original in the library, so the new
     * version cannot carry the aliases it was loaded with — they are unique
     * per polymer type and would collide with the original on save. Aliases
     * the user explicitly changed are kept.
     */
    if (template.aliasHELM === editedMonomerTemplate?.aliasHELM) {
      delete template.aliasHELM;
    }
    if (template.aliasBILN === editedMonomerTemplate?.aliasBILN) {
      delete template.aliasBILN;
    }
  }
  const ref = originalRef ?? data.monomerRef;
  const ket = JSON.stringify({
    root: { templates: [{ $ref: ref }] },
    [ref]: template,
  });
  const sdf = await ketcher.ensureMonomersLibraryDataInSdfFormat(ket, {
    format: 'ket',
  });
  await SettingsManager.withMonomerLibraryLock(() => {
    SettingsManager.assertMonomerLibraryJournalCurrent();
    if (
      editedRef &&
      !isEqual(editor.monomersLibraryParsedJson?.[editedRef], editedTemplate)
    ) {
      throw new Error('The original monomer has changed.');
    }
    if (
      !originalRef &&
      editor.checkIfMonomerSymbolClassPairExists(template.alias, template.class)
    ) {
      throw new Error('A monomer with this code already exists.');
    }
    editor.updateMonomersLibrary(ket, originalRef, true);

    /*
     * Submitting after "Edit" replaces every instance of that monomer on the
     * canvas with the new version. "Duplicate and Edit" leaves the canvas alone,
     * and it is the only library entry point that passes no `original`.
     *
     * The canvas cannot be touched here — macromolecules mode is still hidden —
     * so the swap is queued and performed by the editor on the way back.
     */
    if (original) {
      const savedMonomerItem = editor.monomersLibrary.find(
        (item) =>
          !isAmbiguousMonomerLibraryItem(item) &&
          getMonomerTemplateReferenceFromMonomerItem(item) === ref,
      );

      if (savedMonomerItem) {
        editor.scheduleMonomerWizardInstanceReplacement({
          monomerClass: original.props.MonomerClass,
          symbol: original.props.MonomerCode ?? original.label,
          newMonomerItem: savedMonomerItem,
        });
      }
    }

    if (SettingsManager.persistMonomerLibraryUpdates) {
      SettingsManager.addMonomerLibraryUpdate(
        originalRef
          ? JSON.stringify({ data: ket, editedMonomerRef: originalRef })
          : ket,
      );
    }
  });
  ketcher.libraryUpdateEvent.dispatch(sdf);
};
