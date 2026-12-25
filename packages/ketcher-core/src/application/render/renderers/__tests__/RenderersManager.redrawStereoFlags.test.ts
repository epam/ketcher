import { type Mock } from 'vitest';
import { RenderersManager } from '../RenderersManager';
import { provideEditorInstance } from 'application/editor/editorSingleton';

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

describe('RenderersManager.redrawStereoFlags', () => {
  it('moves every rendered stereo flag so it picks up live stereo-flag settings', () => {
    const moveFlagA = vi.fn();
    const moveFlagB = vi.fn();
    (provideEditorInstance as Mock).mockReturnValue({
      drawingEntitiesManager: {
        stereoFlags: new Map([
          [1, { renderer: { move: moveFlagA } }],
          [2, { renderer: { move: moveFlagB } }],
        ]),
      },
    });

    const manager = Object.create(
      RenderersManager.prototype,
    ) as RenderersManager;

    manager.redrawStereoFlags();

    expect(moveFlagA).toHaveBeenCalledTimes(1);
    expect(moveFlagB).toHaveBeenCalledTimes(1);
  });

  it('does not throw for a stereo flag with no renderer yet', () => {
    (provideEditorInstance as Mock).mockReturnValue({
      drawingEntitiesManager: {
        stereoFlags: new Map([[1, { renderer: undefined }]]),
      },
    });

    const manager = Object.create(
      RenderersManager.prototype,
    ) as RenderersManager;

    expect(() => manager.redrawStereoFlags()).not.toThrow();
  });

  it('does not throw with no stereo flags rendered', () => {
    (provideEditorInstance as Mock).mockReturnValue({
      drawingEntitiesManager: { stereoFlags: new Map() },
    });

    const manager = Object.create(
      RenderersManager.prototype,
    ) as RenderersManager;

    expect(() => manager.redrawStereoFlags()).not.toThrow();
  });
});
