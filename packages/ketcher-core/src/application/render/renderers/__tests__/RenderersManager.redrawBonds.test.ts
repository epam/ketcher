import { type Mock } from 'vitest';
import { RenderersManager } from '../RenderersManager';
import type { BondRenderer } from '../BondRenderer';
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

/**
`ZoomTool.instance` is a read-only accessor on the real class; the module
mock above replaces the whole default export with a plain, writable object,
so this interface describes that mock's shape instead of casting to `any`.
*/
interface MockableZoomTool {
  instance: undefined;
}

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
    (ZoomTool as unknown as MockableZoomTool).instance = undefined;
  });

  it('moves every rendered bond so it picks up live bond-geometry settings', () => {
    const manager = Object.create(
      RenderersManager.prototype,
    ) as RenderersManager;
    const moveBondA = vi.fn();
    const moveBondB = vi.fn();
    manager.bonds = new Map<number, Pick<BondRenderer, 'move'>>([
      [1, { move: moveBondA }],
      [2, { move: moveBondB }],
    ]) as Map<number, BondRenderer>;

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
