import { type Mock } from 'vitest';
import { RenderersManager } from '../RenderersManager';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { ketcherProvider } from 'application/ketcherProvider';
import ZoomTool from 'application/editor/tools/Zoom';
import { Vec2 } from 'domain/entities/vec2';
import type { Loop } from 'application/render/view-model/Loop';

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));
vi.mock('application/ketcherProvider', () => ({
  ketcherProvider: { getKetcher: vi.fn() },
}));
vi.mock('application/editor/tools/Zoom', () => ({
  default: { instance: undefined },
}));

function makeTriangleLoop(): Loop {
  const atomA = { position: new Vec2(0, 0) };
  const atomB = { position: new Vec2(10, 0) };
  const atomC = { position: new Vec2(5, 8.66) };

  return {
    aromatic: true,
    isConvex: true,
    halfEdges: [
      { firstAtom: atomA, secondAtom: atomC, direction: new Vec2(0.5, 0.86) },
      { firstAtom: atomC, secondAtom: atomB, direction: new Vec2(0.5, -0.86) },
      { firstAtom: atomB, secondAtom: atomA, direction: new Vec2(-1, 0) },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ] as any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
}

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

function setUp(aromaticCircleSetting: boolean | undefined) {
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (ZoomTool as any).instance = { canvas };

  return canvas;
}

function callRenderAromaticCircles() {
  const descriptor = Object.getOwnPropertyDescriptor(
    RenderersManager.prototype,
    'renderAromaticCircles',
  );
  if (!descriptor?.value) {
    throw new Error('No method found for renderAromaticCircles');
  }
  descriptor.value.call(
    Object.create(RenderersManager.prototype) as RenderersManager,
  );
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
