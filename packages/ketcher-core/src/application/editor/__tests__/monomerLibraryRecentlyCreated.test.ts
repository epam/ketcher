import { SettingsManager } from 'utilities';
import { setMonomerTemplatePrefix } from 'domain/serializers';
import type { IKetMonomerTemplate } from 'application/formatters/types/ket';
import type { CoreEditor as CoreEditorType } from '../Editor';

/*
Mirrors monomerLibraryRevert.test.ts's module-reset setup: `CoreEditor`'s
constructor needs a live canvas/DOM this subsystem has nothing to do with, so
tests bypass it via `Object.create`, and each test re-imports the module
fresh so module-scope singletons inside `Editor.ts` never leak between
tests.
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

const buildCustomTemplate = (id: string): IKetMonomerTemplate => ({
  type: 'monomerTemplate' as IKetMonomerTemplate['type'],
  class: 'CHEM' as IKetMonomerTemplate['class'],
  naturalAnalogShort: '',
  id,
  fullName: `Test ${id}`,
  alias: id,
  root: { nodes: [] },
  atoms: [],
  bonds: [],
});

describe('Editor.isRecentlyAddedTemplateRef', () => {
  let CoreEditor: typeof CoreEditorType;
  let editor: CoreEditorType;

  beforeEach(async () => {
    localStorage.clear();
    CoreEditor = await importFreshCoreEditor();
    editor = createBareEditor(CoreEditor);
  });

  it('tracks a ref added via a live updateMonomersLibrary call, but not one added only through the startup replay of a persisted update', async () => {
    const liveRef = setMonomerTemplatePrefix('test-live-add');
    const liveTemplate = buildCustomTemplate('test-live-add');
    const replayedRef = setMonomerTemplatePrefix('test-replayed-add');
    const replayedTemplate = buildCustomTemplate('test-replayed-add');

    // Simulate a monomer added, and persisted, in a *prior* session: an
    // entry already sitting in storage before this editor instance loads.
    SettingsManager.addMonomerLibraryUpdate(
      JSON.stringify({
        root: { templates: [{ $ref: replayedRef }] },
        [replayedRef]: replayedTemplate,
      }),
    );

    await editor.ensureDefaultMonomersLibraryLoaded();

    // A genuine live call made during this session.
    editor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: liveRef }] },
        [liveRef]: liveTemplate,
      }),
      undefined,
      true,
    );

    expect(editor.isRecentlyAddedTemplateRef(liveRef)).toBe(true);
    expect(editor.isRecentlyAddedTemplateRef(replayedRef)).toBe(false);
  });
});

describe('Editor.isRecentlyAddedTemplateRef across multiple editor instances', () => {
  it('keeps each editor instance\'s "recently created" set independent, not module-level', async () => {
    localStorage.clear();
    const CoreEditor = await importFreshCoreEditor();
    const firstEditor = createBareEditor(CoreEditor);
    const secondEditor = createBareEditor(CoreEditor);
    await Promise.all([
      firstEditor.ensureDefaultMonomersLibraryLoaded(),
      secondEditor.ensureDefaultMonomersLibraryLoaded(),
    ]);

    const firstRef = setMonomerTemplatePrefix('test-first-editor-add');
    const firstTemplate = buildCustomTemplate('test-first-editor-add');
    const secondRef = setMonomerTemplatePrefix('test-second-editor-add');
    const secondTemplate = buildCustomTemplate('test-second-editor-add');

    firstEditor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: firstRef }] },
        [firstRef]: firstTemplate,
      }),
      undefined,
      true,
    );

    expect(firstEditor.isRecentlyAddedTemplateRef(firstRef)).toBe(true);
    expect(secondEditor.isRecentlyAddedTemplateRef(firstRef)).toBe(false);

    secondEditor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: secondRef }] },
        [secondRef]: secondTemplate,
      }),
      undefined,
      true,
    );

    expect(secondEditor.isRecentlyAddedTemplateRef(secondRef)).toBe(true);
    expect(firstEditor.isRecentlyAddedTemplateRef(secondRef)).toBe(false);
  });
});
