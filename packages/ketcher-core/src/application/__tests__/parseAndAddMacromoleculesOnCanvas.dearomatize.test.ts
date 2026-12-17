import { type Mock } from 'vitest';
import type { StructService } from 'domain/services';
import { parseAndAddMacromoleculesOnCanvas } from '../utils';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { ketcherProvider } from 'application/ketcherProvider';
import { EditorHistory } from '../editor/internal';

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));
vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));
vi.mock('domain/serializers', () => ({
  KetSerializer: class {
    deserializeToDrawingEntities() {
      return {
        drawingEntitiesManager: {
          mergeInto: () => ({ command: {} }),
        },
      };
    }
  },
}));
vi.mock('../editor/internal', () => ({
  EditorHistory: { getInstance: vi.fn(() => ({ update: vi.fn() })) },
}));

function setUp(dearomatizeOnLoad: boolean | undefined) {
  (provideEditorInstance as Mock).mockReturnValue({
    ketcherId: 'ketcher-id',
    drawingEntitiesManager: {},
    renderersContainer: { update: vi.fn() },
  });
  (ketcherProvider.getKetcher as Mock).mockReturnValue({
    settingsService: {
      getSettings: () => ({ 'dearomatize-on-load': dearomatizeOnLoad }),
    },
  });
}

describe('parseAndAddMacromoleculesOnCanvas dearomatize-on-load', () => {
  it('forwards dearomatize-on-load: true to the convert call', async () => {
    setUp(true);
    const convert = vi.fn().mockResolvedValue({ struct: '{}' });
    const structService = { convert } as unknown as StructService;

    await parseAndAddMacromoleculesOnCanvas('mock mol content', structService);

    expect(convert).toHaveBeenCalledWith(
      expect.objectContaining({ struct: 'mock mol content' }),
      { 'dearomatize-on-load': true },
    );
  });

  it('forwards dearomatize-on-load: false to the convert call', async () => {
    setUp(false);
    const convert = vi.fn().mockResolvedValue({ struct: '{}' });
    const structService = { convert } as unknown as StructService;

    await parseAndAddMacromoleculesOnCanvas('mock mol content', structService);

    expect(convert).toHaveBeenCalledWith(expect.anything(), {
      'dearomatize-on-load': false,
    });
  });

  it('skips the convert call entirely for KET input, so no dearomatize option applies', async () => {
    setUp(true);
    const convert = vi.fn();
    const structService = { convert } as unknown as StructService;

    await parseAndAddMacromoleculesOnCanvas(
      '{"root":{"nodes":[]}}',
      structService,
    );

    expect(convert).not.toHaveBeenCalled();
    expect(EditorHistory.getInstance).toHaveBeenCalled();
  });
});
