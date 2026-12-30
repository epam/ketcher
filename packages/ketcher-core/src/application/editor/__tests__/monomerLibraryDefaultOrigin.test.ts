import {
  getMonomerTemplateReferenceFromMonomerItem,
  setMonomerTemplatePrefix,
} from 'domain/serializers';
import { isAmbiguousMonomerLibraryItem } from 'domain/helpers/monomers';
import type { MonomerItemType } from 'domain/types';
import type { IKetMonomerTemplate } from 'application/formatters/types/ket';
import type { CoreEditor as CoreEditorType } from '../Editor';

/*
Mirrors monomerLibraryRevert.test.ts's module-reset setup: `CoreEditor`'s
constructor needs a live canvas/DOM this subsystem has nothing to do with, so
tests bypass it via `Object.create`, and each test re-imports the module
fresh so `defaultMonomersLibraryParsedJsonSnapshot` (a module-scope
singleton inside `Editor.ts`) never leaks between tests.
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

describe('Editor.isTemplateRefInDefaultLibrary', () => {
  let CoreEditor: typeof CoreEditorType;
  let editor: CoreEditorType;

  beforeEach(async () => {
    CoreEditor = await importFreshCoreEditor();
    editor = createBareEditor(CoreEditor);
    await editor.ensureDefaultMonomersLibraryLoaded();
  });

  it('matches a bundled monomer, does not match a custom-added one, and still matches a bundled monomer edited in place', () => {
    const bundledMonomer = editor.monomersLibrary.find(
      (item): item is MonomerItemType => !isAmbiguousMonomerLibraryItem(item),
    ) as MonomerItemType;
    const bundledRef =
      getMonomerTemplateReferenceFromMonomerItem(bundledMonomer);
    expect(editor.isTemplateRefInDefaultLibrary(bundledRef)).toBe(true);

    const customTemplateId = 'test-custom-monomer';
    const customRef = setMonomerTemplatePrefix(customTemplateId);
    const customTemplate: IKetMonomerTemplate = {
      type: 'monomerTemplate' as IKetMonomerTemplate['type'],
      class: 'CHEM' as IKetMonomerTemplate['class'],
      naturalAnalogShort: '',
      id: customTemplateId,
      fullName: 'Test Custom Monomer',
      alias: 'ZZZCustom',
      root: { nodes: [] },
      atoms: [],
      bonds: [],
    };
    editor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: customRef }] },
        [customRef]: customTemplate,
      }),
      undefined,
      true,
    );
    expect(editor.isTemplateRefInDefaultLibrary(customRef)).toBe(false);

    const bundledTemplate = editor.monomersLibraryParsedJson[
      bundledRef
    ] as IKetMonomerTemplate;
    editor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: bundledRef }] },
        [bundledRef]: { ...bundledTemplate, fullName: 'Edited in place' },
      }),
      bundledRef,
      true,
    );
    expect(editor.isTemplateRefInDefaultLibrary(bundledRef)).toBe(true);
  });

  /*
  Regression for a bundled `monomers.ket` data bug (Cy55, InvdG): two
  templates' own `id` field didn't match the `monomerTemplate-` key they were
  stored under, so `getMonomerTemplateReferenceFromMonomerItem` (which
  recomputes the ref from `props.id`) produced a ref no key in the snapshot
  matched - the "Default library" filter checkbox silently excluded them
  (and `isEditedDefaultMonomer`/`canDefaultMonomerSatisfyPresets`, which key
  off the same ref, were equally broken for them). Every bundled monomer
  must match Default, with no exceptions.
  */
  it('every bundled (non-ambiguous) monomer matches Default library', () => {
    const bundledMonomers = editor.monomersLibrary.filter(
      (item): item is MonomerItemType => !isAmbiguousMonomerLibraryItem(item),
    );
    expect(bundledMonomers.length).toBeGreaterThan(0);

    const monomersNotMatchingDefault = bundledMonomers.filter(
      (monomer) => !editor.isMonomerItemInDefaultLibrary(monomer),
    );

    expect(
      monomersNotMatchingDefault.map((monomer) => monomer.props.id),
    ).toEqual([]);
  });
});
