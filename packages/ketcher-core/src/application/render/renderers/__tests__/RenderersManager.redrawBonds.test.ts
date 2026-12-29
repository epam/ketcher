import { type Mock } from 'vitest';
import { RenderersManager } from '../RenderersManager';
import type { BondRenderer } from '../BondRenderer';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { ketcherProvider } from 'application/ketcherProvider';

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));
vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));

const { zoomToolMock } = vi.hoisted(() => ({
  zoomToolMock: { instance: undefined as { canvas: unknown } | undefined },
}));
vi.mock('application/editor/tools/Zoom', () => ({ default: zoomToolMock }));

/**
`redrawBonds()` only calls `.move()` on each rendered bond and re-runs the
aromatic-circle pass (which exits early here, since no canvas is
registered), so this interface declares exactly that surface instead of
claiming the test double is a full `RenderersManager`/`BondRenderer`.
*/
interface BondsOnlyRenderersManager {
  bonds: Map<number, Pick<BondRenderer, 'move'>>;
  redrawBonds(): void;
}

function createManager(): BondsOnlyRenderersManager {
  return Object.create(RenderersManager.prototype) as BondsOnlyRenderersManager;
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
    zoomToolMock.instance = undefined;
  });

  it('moves every rendered bond so it picks up live bond-geometry settings', () => {
    const manager = createManager();
    const moveBondA = vi.fn();
    const moveBondB = vi.fn();
    manager.bonds = new Map([
      [1, { move: moveBondA }],
      [2, { move: moveBondB }],
    ]);

    manager.redrawBonds();

    expect(moveBondA).toHaveBeenCalledTimes(1);
    expect(moveBondB).toHaveBeenCalledTimes(1);
  });

  it('does not throw with no bonds rendered', () => {
    const manager = createManager();
    manager.bonds = new Map();

    expect(() => manager.redrawBonds()).not.toThrow();
  });
});
