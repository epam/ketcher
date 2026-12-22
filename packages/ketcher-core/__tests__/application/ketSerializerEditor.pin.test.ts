import { vi } from 'vitest';
import { CoreEditor, FlexMode } from 'application/editor';
import { FormatterFactory, SupportedFormat } from 'application/formatters';
import { parseAndAddMacromoleculesOnCanvas } from 'application/utils';
import { MonomerMicromolecule, type Struct } from 'domain/entities';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { StructService } from 'domain/services';
import { SettingsManager } from 'utilities';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../helpers/dom';
import { coreEditorTheme, polymerEditorTheme } from '../mock-data';
import {
  SPACER_TEMPLATE_ID,
  createMacromoleculesKet,
  spacerTemplate,
} from '../domain/serializers/ket/fixtures/macromolecules';

const PARSING_ERROR = 'Error during file parsing';
const SPACER_KEY = `monomerTemplate-${SPACER_TEMPLATE_ID}`;

const LIBRARY_ALIASES = {
  idtAliases: { base: 'iSpBase' },
  aliasAxoLabs: 'Sp-axo',
  aliasBILN: 'Sp-biln',
  modificationTypes: ['Natural amino acid'],
};

const expectLibraryAliases = (monomer: BaseMonomer) => {
  expect(monomer.monomerItem.props.idtAliases).toEqual(
    LIBRARY_ALIASES.idtAliases,
  );
  expect(monomer.monomerItem.props.aliasAxoLabs).toBe(
    LIBRARY_ALIASES.aliasAxoLabs,
  );
  expect(monomer.monomerItem.props.aliasBILN).toBe(LIBRARY_ALIASES.aliasBILN);
  expect(monomer.monomerItem.props.modificationTypes).toEqual(
    LIBRARY_ALIASES.modificationTypes,
  );
};

const findStructMonomer = (struct: Struct, label: string): BaseMonomer => {
  const monomer = [...struct.sgroups.values()]
    .filter((sgroup) => sgroup instanceof MonomerMicromolecule)
    .map((sgroup) => sgroup.monomer)
    .find((item) => item.monomerItem.label === label);

  if (!monomer) {
    throw new Error(`No monomer with the label ${label}`);
  }

  return monomer;
};

// Pins how KET reads use the editor, through the application paths callers
// use. Separate file: CoreEditor caches the library after the first
// construction, and the editor singleton is module-level state.
describe('KET reads that use the editor', () => {
  let editor: CoreEditor;
  const structService = {
    convert: vi.fn(),
    layout: vi.fn(),
  } as unknown as StructService;

  beforeAll(async () => {
    vi.spyOn(SettingsManager, 'monomerLibraryUpdates', 'get').mockReturnValue(
      [],
    );
    editor = new CoreEditor({
      canvas: createPolymerEditorCanvas(),
      theme: coreEditorTheme,
      renderersContainer: createRenderersManager(polymerEditorTheme),
      mode: new FlexMode(),
    });
    await editor.ensureDefaultMonomersLibraryLoaded();
    editor.updateMonomersLibrary(
      JSON.stringify({
        root: { templates: [{ $ref: SPACER_KEY }] },
        [SPACER_KEY]: { ...spacerTemplate, ...LIBRARY_ALIASES },
      }),
    );
  });

  beforeEach(() => {
    // jsdom has no SVG layout; these tests read the model, not the canvas.
    vi.spyOn(editor.renderersContainer, 'update').mockImplementation(
      () => undefined,
    );
  });

  const editorMonomers = () => [
    ...editor.drawingEntitiesManager.monomers.values(),
  ];

  // The editor keeps what earlier tests added, so look only at new monomers.
  const spacerAddedBy = async (add: () => unknown): Promise<BaseMonomer> => {
    const before = new Set(editorMonomers());

    await add();

    const spacer = editorMonomers().find(
      (monomer) => !before.has(monomer) && monomer.monomerItem.label === 'Sp',
    );

    if (!spacer) {
      throw new Error('No spacer was added');
    }

    return spacer;
  };

  afterEach(() => {
    vi.clearAllMocks();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  describe('paste of a KET fragment in the macromolecules editor', () => {
    it('fills the alias fields that the pasted template lacks from the editor library', async () => {
      expectLibraryAliases(
        await spacerAddedBy(() =>
          editor.mode.pasteKetFormatFragment(
            JSON.stringify(createMacromoleculesKet()),
          ),
        ),
      );
    });

    it('reports a monomer node whose template is missing on the editor error event', () => {
      const dispatch = vi.spyOn(editor.events.error, 'dispatch');
      const ket = createMacromoleculesKet();

      delete ket[SPACER_KEY];
      const monomerCount = editor.drawingEntitiesManager.monomers.size;

      expect(() =>
        editor.mode.pasteKetFormatFragment(JSON.stringify(ket)),
      ).toThrow();
      expect(dispatch).toHaveBeenCalledWith(PARSING_ERROR);
      expect(editor.drawingEntitiesManager.monomers.size).toBe(monomerCount);
    });
  });

  describe('parseAndAddMacromoleculesOnCanvas', () => {
    it('adds the monomers to the editor with the alias fields from its library', async () => {
      expectLibraryAliases(
        await spacerAddedBy(() =>
          parseAndAddMacromoleculesOnCanvas(
            JSON.stringify(createMacromoleculesKet()),
            structService,
          ),
        ),
      );
    });
  });

  describe('KET formatter while an editor exists', () => {
    it('gives the struct monomers the alias fields from the editor library', async () => {
      const formatter = new FormatterFactory(structService).create(
        SupportedFormat.ket,
      );

      const struct = await formatter.getStructureFromStringAsync(
        JSON.stringify(createMacromoleculesKet()),
      );

      expectLibraryAliases(findStructMonomer(struct, 'Sp'));
    });
  });
});
