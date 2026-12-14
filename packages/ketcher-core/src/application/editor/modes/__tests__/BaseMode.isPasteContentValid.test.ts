import { type Mock } from 'vitest';
import { BaseMode } from 'application/editor/modes/BaseMode';
import { Command } from 'domain/entities/Command';
import { Vec2 } from 'domain/entities';
import { provideEditorInstance } from '../../editorSingleton';

vi.mock('../../editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));

vi.mock('application/formatters/identifyStructFormat', () => ({
  identifyStructFormat: vi.fn(() => 'ket'),
}));

const drawingEntitiesManager = { monomers: new Map() };

vi.mock('domain/serializers/ket/ketSerializer', () => ({
  KetSerializer: class {
    deserializeToDrawingEntities = vi.fn(() => ({ drawingEntitiesManager }));
  },
}));

class TestMode extends BaseMode {
  isPasteAllowedByMode = vi.fn(() => true);
  canPasteInMode = vi.fn(() => true);

  constructor() {
    super('sequence-layout-mode');
  }

  getNewNodePosition() {
    return new Vec2(0, 0);
  }

  applyAdditionalPasteOperations() {
    return new Command();
  }

  isPasteAvailable() {
    return true;
  }

  scrollForView() {
    // not needed in these tests
  }
}

describe('BaseMode.isPasteContentValid', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (provideEditorInstance as Mock).mockReturnValue({
      ketcherId: 'ketcher-id',
    });
  });

  // #12682: opening a context menu checks Paste availability. That check must
  // not run the paste preparation, which deletes the selection in Sequence mode.
  it('uses the side-effect-free check and does not prepare a paste', async () => {
    const mode = new TestMode();

    await expect(mode.isPasteContentValid('{"root":{}}')).resolves.toBe(true);

    expect(mode.canPasteInMode).toHaveBeenCalledWith(drawingEntitiesManager);
    expect(mode.isPasteAllowedByMode).not.toHaveBeenCalled();
  });

  it('returns false when the mode rejects the content', async () => {
    const mode = new TestMode();
    mode.canPasteInMode.mockReturnValue(false);

    await expect(mode.isPasteContentValid('{"root":{}}')).resolves.toBe(false);
    expect(mode.isPasteAllowedByMode).not.toHaveBeenCalled();
  });
});
