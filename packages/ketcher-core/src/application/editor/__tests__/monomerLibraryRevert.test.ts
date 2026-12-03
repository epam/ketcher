import type { SettingsManager as SettingsManagerType } from 'utilities';
import {
  getMonomerTemplateReferenceFromMonomerItem,
  setMonomerTemplatePrefix,
} from 'domain/serializers';
import { isAmbiguousMonomerLibraryItem } from 'domain/helpers/monomers';
import type { MonomerItemType } from 'domain/types';
import type { IKetMonomerTemplate } from 'application/formatters/types/ket';
import type { CoreEditor as CoreEditorType } from '../Editor';

// Mirrors the `!isAmbiguousMonomerLibraryItem(item) && getMonomerTemplateReferenceFromMonomerItem(item) === ref`
// idiom used throughout `Editor.ts` itself (e.g. `isMonomerPlacedOnCanvas`).
const findByRef = (
  monomersLibrary: CoreEditorType['monomersLibrary'],
  ref: string,
) =>
  monomersLibrary.find(
    (item): item is MonomerItemType =>
      !isAmbiguousMonomerLibraryItem(item) &&
      getMonomerTemplateReferenceFromMonomerItem(item) === ref,
  );

/*
`CoreEditor`'s constructor needs a live canvas/DOM/RenderersManager that this
subsystem has nothing to do with, so these tests bypass it entirely via
`Object.create` and stub only the handful of fields the methods under test
touch (`events`, `pendingMonomerLibraryUpdates`). `defaultMonomersLibrarySnapshot`
/ `persistentMonomersLibrary` are module-scope singletons inside `Editor.ts`,
so each test re-imports the module fresh (`vi.resetModules()`) to avoid one
test's edits leaking into the next through that shared state.
*/

const importFreshCoreEditor = async () => {
  vi.resetModules();
  const [
    { CoreEditor },
    { KetSerializer },
    { monomerFactory },
    { SettingsManager },
  ] = await Promise.all([
    import('../Editor'),
    import('domain/serializers'),
    import('application/editor/operations/monomer/monomerFactory'),
    import('utilities'),
  ]);
  // Normally done in the constructor; required by `parseMonomersLibrary`.
  // Must be the same module instance graph as the freshly re-imported
  // `CoreEditor` above, since `vi.resetModules()` gives each import batch
  // its own `KetSerializer` class (static state does not carry over).
  KetSerializer.setMonomerFactory(monomerFactory);
  return { CoreEditor, SettingsManager };
};

/*
`Editor.updateMonomersLibrary` only performs the in-memory upsert — it
never writes to `localStorage` itself. The actual persistence call is made
by the caller (e.g. `MonomerCreationWizard.library.ts`'s `saveLibraryMonomer`,
which separately calls `SettingsManager.addMonomerLibraryUpdate` after a
successful edit). This mirrors that pairing for a same-type/same-code edit.
*/
const editMonomerLikeTheWizardDoes = (
  editor: CoreEditorType,
  settings: typeof SettingsManagerType,
  ref: string,
  editedTemplate: unknown,
) => {
  const ket = JSON.stringify({
    root: { templates: [{ $ref: ref }] },
    [ref]: editedTemplate,
  });
  editor.updateMonomersLibrary(ket, ref, true);
  settings.addMonomerLibraryUpdate(
    JSON.stringify({ data: ket, editedMonomerRef: ref }),
  );
};

const createBareEditor = (
  CoreEditor: typeof CoreEditorType,
): CoreEditorType => {
  const editor = Object.create(CoreEditor.prototype) as CoreEditorType;
  (
    editor as unknown as { pendingMonomerLibraryUpdates: unknown[] }
  ).pendingMonomerLibraryUpdates = [];
  editor.events = {
    updateMonomersLibrary: { dispatch: vi.fn() },
    openErrorModal: { dispatch: vi.fn() },
  } as unknown as CoreEditorType['events'];
  return editor;
};

describe('Editor monomer library revert-to-default', () => {
  let CoreEditor: typeof CoreEditorType;
  let SettingsManager: typeof SettingsManagerType;
  let editor: CoreEditorType;

  beforeEach(async () => {
    localStorage.clear();
    ({ CoreEditor, SettingsManager } = await importFreshCoreEditor());
    editor = createBareEditor(CoreEditor);
    await editor.ensureDefaultMonomersLibraryLoaded();
  });

  it('marks a default monomer as edited once superseded via editedMonomerRef, and clears it on revert', () => {
    const originalMonomer = editor.monomersLibrary.find(
      (item): item is MonomerItemType => !isAmbiguousMonomerLibraryItem(item),
    ) as MonomerItemType;
    const ref = getMonomerTemplateReferenceFromMonomerItem(originalMonomer);
    const originalTemplate = editor.monomersLibraryParsedJson[
      ref
    ] as IKetMonomerTemplate;
    const originalFullName = originalTemplate.fullName;

    expect(editor.isEditedDefaultMonomer(originalMonomer)).toBe(false);

    const editedTemplate = {
      ...originalTemplate,
      fullName: `${originalFullName} (edited)`,
    };
    editor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: ref }] },
        [ref]: editedTemplate,
      }),
      ref,
      true,
    );

    const editedMonomer = findByRef(
      editor.monomersLibrary,
      ref,
    ) as MonomerItemType;

    expect(editor.isEditedDefaultMonomer(editedMonomer)).toBe(true);
    expect(
      (editor.monomersLibraryParsedJson[ref] as IKetMonomerTemplate).fullName,
    ).toBe(`${originalFullName} (edited)`);
    // The id is kept stable across the supersede, same as a wizard "Edit".
    expect(editedMonomer.props.id).toBe(originalMonomer.props.id);

    editor.revertMonomerToDefault(editedMonomer);

    const revertedMonomer = findByRef(
      editor.monomersLibrary,
      ref,
    ) as MonomerItemType;

    expect(editor.isEditedDefaultMonomer(revertedMonomer)).toBe(false);
    expect(
      (editor.monomersLibraryParsedJson[ref] as IKetMonomerTemplate).fullName,
    ).toBe(originalFullName);
    expect(revertedMonomer.props.id).toBe(originalMonomer.props.id);
  });

  it('removes a reverted edit from storage and the applied journal so a fresh load sees the default', async () => {
    const originalMonomer = editor.monomersLibrary.find(
      (item): item is MonomerItemType => !isAmbiguousMonomerLibraryItem(item),
    ) as MonomerItemType;
    const ref = getMonomerTemplateReferenceFromMonomerItem(originalMonomer);
    const originalTemplate = editor.monomersLibraryParsedJson[
      ref
    ] as IKetMonomerTemplate;
    const originalFullName = originalTemplate.fullName;

    editMonomerLikeTheWizardDoes(editor, SettingsManager, ref, {
      ...originalTemplate,
      fullName: 'Edited name',
    });
    expect(
      SettingsManager.monomerLibraryUpdates.some(
        (update) => JSON.parse(update)?.editedMonomerRef === ref,
      ),
    ).toBe(true);
    expect(SettingsManager.appliedMonomerLibraryUpdates).toEqual(
      SettingsManager.monomerLibraryUpdates,
    );

    const editedMonomer = findByRef(
      editor.monomersLibrary,
      ref,
    ) as MonomerItemType;
    editor.revertMonomerToDefault(editedMonomer);

    // The edit entry is gone from storage entirely — no counteracting
    // "revert" entry was written in its place.
    expect(
      SettingsManager.monomerLibraryUpdates.some((update) => {
        const parsed = JSON.parse(update);
        return (
          parsed?.editedMonomerRef === ref || 'revertedMonomerRef' in parsed
        );
      }),
    ).toBe(false);
    expect(SettingsManager.appliedMonomerLibraryUpdates).toEqual(
      SettingsManager.monomerLibraryUpdates,
    );

    // A later editor instance in the same session replays what remains in
    // storage on top of a freshly parsed default library: with the edit
    // gone, it should be indistinguishable from a monomer never touched.
    const secondEditor = createBareEditor(CoreEditor);
    await secondEditor.ensureDefaultMonomersLibraryLoaded();
    const replayedMonomer = findByRef(
      secondEditor.monomersLibrary,
      ref,
    ) as MonomerItemType;

    expect(secondEditor.isEditedDefaultMonomer(replayedMonomer)).toBe(false);
    expect(
      (secondEditor.monomersLibraryParsedJson[ref] as IKetMonomerTemplate)
        .fullName,
    ).toBe(originalFullName);
  });

  it('reverts the live monomer without removing the stored edit when persistence is disabled', () => {
    const [originalMonomer] = editor.monomersLibrary.filter(
      (item): item is MonomerItemType => !isAmbiguousMonomerLibraryItem(item),
    );
    const ref = getMonomerTemplateReferenceFromMonomerItem(originalMonomer);
    const originalTemplate = editor.monomersLibraryParsedJson[
      ref
    ] as IKetMonomerTemplate;
    editMonomerLikeTheWizardDoes(editor, SettingsManager, ref, {
      ...originalTemplate,
      fullName: 'Stored name',
    });
    const storedUpdates = SettingsManager.monomerLibraryUpdates;
    SettingsManager.persistMonomerLibraryUpdates = false;

    const editedMonomer = findByRef(
      editor.monomersLibrary,
      ref,
    ) as MonomerItemType;
    editor.revertMonomerToDefault(editedMonomer);

    expect(editor.monomersLibraryParsedJson[ref]).toEqual(originalTemplate);
    expect(SettingsManager.monomerLibraryUpdates).toEqual(storedUpdates);
  });

  it('keeps other edits and leaves a change from another tab unapplied when reverting a monomer', () => {
    const [firstMonomer, secondMonomer] = editor.monomersLibrary.filter(
      (item): item is MonomerItemType => !isAmbiguousMonomerLibraryItem(item),
    );
    const firstRef = getMonomerTemplateReferenceFromMonomerItem(firstMonomer);
    const secondRef = getMonomerTemplateReferenceFromMonomerItem(secondMonomer);
    const firstTemplate = editor.monomersLibraryParsedJson[
      firstRef
    ] as IKetMonomerTemplate;
    const secondTemplate = editor.monomersLibraryParsedJson[
      secondRef
    ] as IKetMonomerTemplate;

    // Edit both (persisting each the way the wizard's save path does),
    // then revert only the first.
    editMonomerLikeTheWizardDoes(editor, SettingsManager, firstRef, {
      ...firstTemplate,
      fullName: 'First (edited)',
    });
    editMonomerLikeTheWizardDoes(editor, SettingsManager, secondRef, {
      ...secondTemplate,
      fullName: 'Second (edited)',
    });
    const appliedBeforeForeignEdit =
      SettingsManager.appliedMonomerLibraryUpdates;
    const foreignEdit = JSON.stringify({
      removedMonomerRef: 'monomerTemplate-peer',
    });
    SettingsManager.monomerLibraryUpdates = [
      ...SettingsManager.monomerLibraryUpdates,
      foreignEdit,
    ];

    const editedFirstMonomer = findByRef(
      editor.monomersLibrary,
      firstRef,
    ) as MonomerItemType;
    editor.revertMonomerToDefault(editedFirstMonomer);

    expect(SettingsManager.monomerLibraryUpdates).toContain(foreignEdit);
    expect(SettingsManager.appliedMonomerLibraryUpdates).toEqual(
      appliedBeforeForeignEdit,
    );
    expect(editor.isEditedDefaultMonomer(editedFirstMonomer)).toBe(false);
    expect(
      (editor.monomersLibraryParsedJson[firstRef] as IKetMonomerTemplate)
        .fullName,
    ).toBe(firstTemplate.fullName);

    // The second monomer's edit is untouched by reverting the first.
    const stillEditedSecondMonomer = findByRef(
      editor.monomersLibrary,
      secondRef,
    ) as MonomerItemType;
    expect(editor.isEditedDefaultMonomer(stillEditedSecondMonomer)).toBe(true);
    expect(
      (editor.monomersLibraryParsedJson[secondRef] as IKetMonomerTemplate)
        .fullName,
    ).toBe('Second (edited)');
  });

  it('does not mark a user-made monomer (no default counterpart) as edited when re-edited', () => {
    // `getMonomerTemplateReferenceFromMonomerItem` (and thus the ref that
    // `updateMonomersLibrary` actually upserts under) is derived from the
    // parsed item's `props.id`, not from whatever key wraps it in the
    // input JSON — fix the id so the resulting ref is predictable.
    const newTemplateId = 'test-user-made';
    const newRef = setMonomerTemplatePrefix(newTemplateId);
    const newTemplate: IKetMonomerTemplate = {
      type: 'monomerTemplate' as IKetMonomerTemplate['type'],
      class: 'CHEM' as IKetMonomerTemplate['class'],
      naturalAnalogShort: '',
      id: newTemplateId,
      fullName: 'Test Monomer',
      alias: 'ZZZTest',
      root: { nodes: [] },
      atoms: [],
      bonds: [],
    };
    editor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: newRef }] },
        [newRef]: newTemplate,
      }),
      undefined,
      true,
    );
    const userMadeMonomer = findByRef(
      editor.monomersLibrary,
      newRef,
    ) as MonomerItemType;
    expect(userMadeMonomer).toBeDefined();
    expect(editor.isUserMadeMonomer(userMadeMonomer)).toBe(true);

    // Re-edit it via the same editedMonomerRef path "Edit" uses.
    editor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: newRef }] },
        [newRef]: { ...newTemplate, fullName: 'Test Monomer (renamed)' },
      }),
      newRef,
      true,
    );
    const reEditedMonomer = findByRef(
      editor.monomersLibrary,
      newRef,
    ) as MonomerItemType;

    expect(editor.isEditedDefaultMonomer(reEditedMonomer)).toBe(false);
  });
});
