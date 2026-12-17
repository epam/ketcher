import { type Mock } from 'vitest';
import { RenderersManager } from '../RenderersManager';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { ketcherProvider } from 'application/ketcherProvider';
import ZoomTool from 'application/editor/tools/Zoom';

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));
vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));
vi.mock('application/editor/tools/Zoom', () => ({
  default: { instance: undefined },
}));

describe('RenderersManager.redrawBonds', () => {
  beforeEach(() => {
    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { loops: [] },
    });
    (ketcherProvider.getKetcher as Mock).mockReturnValue({
      settingsService: { getSettings: () => ({}) },
    });
    // No canvas registered, so the aromatic-circle redraw this also
    // triggers returns early without needing a full D3 canvas mock.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ZoomTool as any).instance = undefined;
  });

  it('moves every rendered bond so it picks up live bond-geometry settings', () => {
    const manager = Object.create(
      RenderersManager.prototype,
    ) as RenderersManager;
    const moveBondA = vi.fn();
    const moveBondB = vi.fn();
    manager.bonds = new Map([
      [1, { move: moveBondA }],
      [2, { move: moveBondB }],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ] as any);

    manager.redrawBonds();

    expect(moveBondA).toHaveBeenCalledTimes(1);
    expect(moveBondB).toHaveBeenCalledTimes(1);
  });

  it('does not throw with no bonds rendered', () => {
    const manager = Object.create(
      RenderersManager.prototype,
    ) as RenderersManager;
    manager.bonds = new Map();

    expect(() => manager.redrawBonds()).not.toThrow();
  });
});
