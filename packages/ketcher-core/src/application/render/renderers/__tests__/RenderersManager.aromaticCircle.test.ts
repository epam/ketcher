import { type Mock } from 'vitest';
import { RenderersManager } from '../RenderersManager';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { ketcherProvider } from 'application/ketcherProvider';
import { Vec2 } from 'domain/entities/vec2';

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));
vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));

function createFakeCanvas() {
  const appendedTags: string[] = [];
  const chainable = {
    attr: vi.fn(() => chainable),
  };
  return {
    appendedTags,
    selectAll: vi.fn(() => ({ remove: vi.fn() })),
    append: vi.fn((tag: string) => {
      appendedTags.push(tag);
      return chainable;
    }),
  };
}

type FakeCanvas = ReturnType<typeof createFakeCanvas>;

const { zoomToolMock } = vi.hoisted(() => ({
  zoomToolMock: {
    instance: undefined as { canvas: unknown } | undefined,
  },
}));
vi.mock('application/editor/tools/Zoom', () => ({ default: zoomToolMock }));

function makeTriangleLoop() {
  const atomA = { position: new Vec2(0, 0) };
  const atomB = { position: new Vec2(10, 0) };
  const atomC = { position: new Vec2(5, 8.66) };

  return {
    aromatic: true,
    isConvex: true,
    // `direction` is only read by the non-convex (dashed polygon) branch,
    // exercised by the aromaticCircle-disabled case below.
    halfEdges: [
      { firstAtom: atomA, secondAtom: atomC, direction: new Vec2(0.5, 0.86) },
      {
        firstAtom: atomC,
        secondAtom: atomB,
        direction: new Vec2(0.5, -0.86),
      },
      { firstAtom: atomB, secondAtom: atomA, direction: new Vec2(-1, 0) },
    ],
  };
}

function setUp(aromaticCircleSetting: boolean | undefined): FakeCanvas {
  const loop = makeTriangleLoop();
  const canvas = createFakeCanvas();

  (provideEditorInstance as Mock).mockReturnValue({
    ketcherId: 'ketcher-id',
    viewModel: { loops: [loop] },
  });
  (ketcherProvider.getKetcher as Mock).mockReturnValue({
    settingsService: {
      getSettings: () => ({ aromaticCircle: aromaticCircleSetting }),
    },
  });
  zoomToolMock.instance = { canvas };

  return canvas;
}

function callRenderAromaticCircles() {
  const manager = Object.create(RenderersManager.prototype) as RenderersManager;
  manager.runPostRenderMethods();
}

describe('RenderersManager.renderAromaticCircles', () => {
  it('draws a circle for a convex aromatic loop when aromaticCircle is enabled', () => {
    const canvas = setUp(true);
    callRenderAromaticCircles();
    expect(canvas.appendedTags).toContain('circle');
    expect(canvas.appendedTags).not.toContain('path');
  });

  it('draws a dashed polygon instead of a circle when aromaticCircle is disabled', () => {
    const canvas = setUp(false);
    callRenderAromaticCircles();
    expect(canvas.appendedTags).not.toContain('circle');
  });

  it('defaults to drawing a circle with no settings available', () => {
    const canvas = setUp(undefined);
    callRenderAromaticCircles();
    expect(canvas.appendedTags).toContain('circle');
  });
});
