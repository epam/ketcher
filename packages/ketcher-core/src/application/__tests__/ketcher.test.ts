import { vi } from 'vitest';
import type { StructService } from '../../domain/services';
import type { FormatterFactory } from '../formatters';
import {
  resetEditorInstance,
  setEditorInstance,
} from '../editor/editorSingleton';
import type { CoreEditor, Editor } from '../editor';
import { EditorType } from '../editor/editor.types';
import type { ISettingsService, Settings, SettingsListener } from '../settings';
import { Ketcher } from '../ketcher';
import { getStructure } from '../getStructure';

vi.mock('../getStructure', () => ({
  getStructure: vi.fn().mockResolvedValue('{}'),
}));

describe('Ketcher.getSequence', () => {
  const ketcher = new Ketcher({} as StructService, {} as FormatterFactory);

  beforeEach(() => {
    resetEditorInstance();
  });

  afterEach(() => {
    resetEditorInstance();
  });

  it('rejects when the macromolecules editor is unavailable', async () => {
    await expect(ketcher.getSequence()).rejects.toThrow(
      'Cannot get a sequence because the macromolecules editor is unavailable.',
    );
  });
});

describe('Ketcher.getKet (#13123)', () => {
  const ketcher = new Ketcher({} as StructService, {} as FormatterFactory);

  beforeEach(() => {
    resetEditorInstance();
    vi.mocked(getStructure).mockClear();
  });

  afterEach(() => {
    resetEditorInstance();
  });

  it('does not pass the macromolecules editor selection through to serialization', async () => {
    // getKet() must not pass this selection on to KetSerializer.serialize() in
    // Macromolecules mode: it describes monomers/bonds, not the atoms of a
    // molecule fragment, and KetSerializer only clears initiallySelected flags
    // left 'invalid' by an earlier setMolecule()/addFragment() call when no
    // selection is given (see ketSerializer.ts). Passing it through causes
    // getKet() to throw once such a fragment is present.
    ketcher.addEditor({
      selection: () => ({ monomers: [1] }),
    } as unknown as Editor);
    setEditorInstance({
      _type: EditorType.Macromolecules,
      ensureDefaultMonomersLibraryLoaded: vi.fn().mockResolvedValue(undefined),
      drawingEntitiesManager: {
        micromoleculesHiddenEntities: { clone: () => ({}) },
      },
    } as unknown as CoreEditor);

    await ketcher.getKet();

    expect(vi.mocked(getStructure)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getStructure).mock.calls[0][5]).toBeUndefined();
  });

  it('still passes the editor selection through in Molecules mode', async () => {
    const selection = { atoms: [0] };
    ketcher.addEditor({
      struct: () => ({}),
      selection: () => selection,
    } as unknown as Editor);

    await ketcher.getKet();

    expect(vi.mocked(getStructure)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getStructure).mock.calls[0][5]).toBe(selection);
  });
});

describe('Ketcher settings-change handling', () => {
  afterEach(() => {
    resetEditorInstance();
  });

  function createSettingsService() {
    let listener: SettingsListener | undefined;
    const settingsService: Partial<ISettingsService> = {
      subscribe: (newListener: SettingsListener) => {
        listener = newListener;
        return () => {
          listener = undefined;
        };
      },
    };
    return {
      settingsService: settingsService as ISettingsService,
      emit: (settings: Settings) => listener?.(settings),
    };
  }

  function mockMacroEditor(ketcherId: string) {
    const redrawAtomLabels = vi.fn();
    const redrawBonds = vi.fn();
    const redrawStereoFlags = vi.fn();
    const editor = {
      ketcherId,
      renderersContainer: { redrawAtomLabels, redrawBonds, redrawStereoFlags },
    } as unknown as CoreEditor;
    setEditorInstance(editor);
    return { redrawAtomLabels, redrawBonds, redrawStereoFlags };
  }

  it('redraws macro atom labels, bonds, and stereo flags for the macro editor registered to this ketcher instance', () => {
    const { settingsService, emit } = createSettingsService();
    const ketcher = new Ketcher(
      {} as StructService,
      {} as FormatterFactory,
      settingsService,
    );
    const { redrawAtomLabels, redrawBonds, redrawStereoFlags } =
      mockMacroEditor(ketcher.id);

    emit({} as Settings);

    expect(redrawAtomLabels).toHaveBeenCalledTimes(1);
    expect(redrawBonds).toHaveBeenCalledTimes(1);
    expect(redrawStereoFlags).toHaveBeenCalledTimes(1);
  });

  it('does not redraw when the registered macro editor belongs to a different ketcher instance', () => {
    const { settingsService, emit } = createSettingsService();
    new Ketcher({} as StructService, {} as FormatterFactory, settingsService);
    const { redrawAtomLabels, redrawBonds, redrawStereoFlags } =
      mockMacroEditor('some-other-ketcher-id');

    emit({} as Settings);

    expect(redrawAtomLabels).not.toHaveBeenCalled();
    expect(redrawBonds).not.toHaveBeenCalled();
    expect(redrawStereoFlags).not.toHaveBeenCalled();
  });

  it('does not throw when no macro editor is registered', () => {
    const { settingsService, emit } = createSettingsService();
    new Ketcher({} as StructService, {} as FormatterFactory, settingsService);

    expect(() => emit({} as Settings)).not.toThrow();
  });
});
