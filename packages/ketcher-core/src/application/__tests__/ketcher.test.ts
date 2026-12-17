import type { StructService } from '../../domain/services';
import type { FormatterFactory } from '../formatters';
import {
  resetEditorInstance,
  setEditorInstance,
} from '../editor/editorSingleton';
import type { CoreEditor } from '../editor/Editor';
import type { ISettingsService, Settings, SettingsListener } from '../settings';
import { Ketcher } from '../ketcher';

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
    const editor = {
      ketcherId,
      renderersContainer: { redrawAtomLabels, redrawBonds },
    } as unknown as CoreEditor;
    setEditorInstance(editor);
    return { redrawAtomLabels, redrawBonds };
  }

  it('redraws macro atom labels and bonds for the macro editor registered to this ketcher instance', () => {
    const { settingsService, emit } = createSettingsService();
    const ketcher = new Ketcher(
      {} as StructService,
      {} as FormatterFactory,
      settingsService,
    );
    const { redrawAtomLabels, redrawBonds } = mockMacroEditor(ketcher.id);

    emit({} as Settings);

    expect(redrawAtomLabels).toHaveBeenCalledTimes(1);
    expect(redrawBonds).toHaveBeenCalledTimes(1);
  });

  it('does not redraw when the registered macro editor belongs to a different ketcher instance', () => {
    const { settingsService, emit } = createSettingsService();
    new Ketcher({} as StructService, {} as FormatterFactory, settingsService);
    const { redrawAtomLabels, redrawBonds } = mockMacroEditor(
      'some-other-ketcher-id',
    );

    emit({} as Settings);

    expect(redrawAtomLabels).not.toHaveBeenCalled();
    expect(redrawBonds).not.toHaveBeenCalled();
  });

  it('does not throw when no macro editor is registered', () => {
    const { settingsService, emit } = createSettingsService();
    new Ketcher({} as StructService, {} as FormatterFactory, settingsService);

    expect(() => emit({} as Settings)).not.toThrow();
  });
});
