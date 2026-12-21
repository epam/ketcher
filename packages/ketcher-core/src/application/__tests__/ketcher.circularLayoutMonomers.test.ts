import type { StructService } from '../../domain/services';
import type { FormatterFactory } from '../formatters';
import type { ISettingsService } from '../settings';
import {
  resetEditorInstance,
  setEditorInstance,
} from '../editor/editorSingleton';
import { Ketcher } from '../ketcher';

vi.mock('domain/serializers/ket/ketSerializer', () => ({
  KetSerializer: class {
    serialize() {
      return {};
    }
  },
}));

function makeKetcher(settings: Record<string, unknown>) {
  const layout = vi.fn().mockResolvedValue({ struct: '{}' });
  const structService = { layout } as unknown as StructService;
  const settingsService = {
    getSettings: () => settings,
    subscribe: () => {},
  } as unknown as ISettingsService;

  const ketcher = new Ketcher(
    structService,
    {} as FormatterFactory,
    settingsService,
  );

  setEditorInstance({
    drawingEntitiesManager: {},
  } as never);

  return { ketcher, layout };
}

describe('Ketcher.circularLayoutMonomers', () => {
  const originalFlag = globalThis.isPolymerEditorTurnedOn;

  beforeEach(() => {
    globalThis.isPolymerEditorTurnedOn = true;
  });

  afterEach(() => {
    resetEditorInstance();
    globalThis.isPolymerEditorTurnedOn = originalFlag;
  });

  it('forwards reaction component margin settings but keeps smart-layout false regardless of the setting', async () => {
    const { ketcher, layout } = makeKetcher({
      'smart-layout': true,
      reactionComponentMarginSize: 12,
      reactionComponentMarginSizeUnit: 'px',
    });

    await ketcher.circularLayoutMonomers();

    expect(layout).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        'smart-layout': false,
        'reaction-component-margin-size': 12,
        'reaction-component-margin-size-unit': 'px',
      }),
    );
  });

  it('defaults smart-layout to false with no settings service', async () => {
    const layout = vi.fn().mockResolvedValue({ struct: '{}' });
    const structService = { layout } as unknown as StructService;
    const ketcher = new Ketcher(structService, {} as FormatterFactory);
    setEditorInstance({ drawingEntitiesManager: {} } as never);

    await ketcher.circularLayoutMonomers();

    expect(layout).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ 'smart-layout': false }),
    );
  });
});
