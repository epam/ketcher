import { getMonomerTemplateReferenceFromMonomerItem } from 'domain/serializers';
import { isAmbiguousMonomerLibraryItem } from 'domain/helpers/monomers';
import type { MonomerItemType } from 'domain/types';
import type { IKetMonomerTemplate } from 'application/formatters/types/ket';
import type { CoreEditor as CoreEditorType } from '../Editor';

/*
Mirrors monomerLibraryRevert.test.ts's module-reset setup: `CoreEditor`'s
constructor needs a live canvas/DOM this subsystem has nothing to do with, so
tests bypass it via `Object.create`, and each test re-imports the module
fresh so `defaultMonomersLibrarySnapshot` (a module-scope singleton inside
`Editor.ts`) never leaks between tests.
*/
const importFreshCoreEditor = async () => {
  vi.resetModules();
  const [{ CoreEditor }, { KetSerializer }, { monomerFactory }] =
    await Promise.all([
      import('../Editor'),
      import('domain/serializers'),
      import('application/editor/operations/monomer/monomerFactory'),
    ]);
  KetSerializer.setMonomerFactory(monomerFactory);
  return CoreEditor;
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

const findByRef = (
  monomersLibrary: CoreEditorType['monomersLibrary'],
  ref: string,
) =>
  monomersLibrary.find(
    (item): item is MonomerItemType =>
      !isAmbiguousMonomerLibraryItem(item) &&
      getMonomerTemplateReferenceFromMonomerItem(item) === ref,
  );

describe('Editor.updateMonomersLibrary preserves tags on insert and upsert', () => {
  let CoreEditor: typeof CoreEditorType;
  let editor: CoreEditorType;

  beforeEach(async () => {
    CoreEditor = await importFreshCoreEditor();
    editor = createBareEditor(CoreEditor);
    await editor.ensureDefaultMonomersLibraryLoaded();
  });

  it('keeps tags on insert, and replaces (not merges) them on a same-ref upsert', () => {
    const templateId = 'test-tagged-monomer';
    const ref = `monomerTemplate-${templateId}`;
    const baseTemplate: IKetMonomerTemplate = {
      type: 'monomerTemplate' as IKetMonomerTemplate['type'],
      class: 'CHEM' as IKetMonomerTemplate['class'],
      naturalAnalogShort: '',
      id: templateId,
      fullName: 'Test Tagged Monomer',
      alias: 'ZZZTagged',
      root: { nodes: [] },
      atoms: [],
      bonds: [],
    };

    editor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: ref }] },
        [ref]: { ...baseTemplate, tags: ['My Library'] },
      }),
      undefined,
      true,
    );

    const insertedMonomer = findByRef(
      editor.monomersLibrary,
      ref,
    ) as MonomerItemType;
    expect(insertedMonomer.props.tags).toEqual(['My Library']);
    expect(
      (editor.monomersLibraryParsedJson[ref] as IKetMonomerTemplate).tags,
    ).toEqual(['My Library']);

    editor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: ref }] },
        [ref]: { ...baseTemplate, tags: ['Other'] },
      }),
      ref,
      true,
    );

    const upsertedMonomer = findByRef(
      editor.monomersLibrary,
      ref,
    ) as MonomerItemType;
    expect(upsertedMonomer.props.tags).toEqual(['Other']);
    expect(
      (editor.monomersLibraryParsedJson[ref] as IKetMonomerTemplate).tags,
    ).toEqual(['Other']);
  });
});
