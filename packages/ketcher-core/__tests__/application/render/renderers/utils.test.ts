import { vi } from 'vitest';
import { getRenderedStructuresBbox } from 'application/render/renderers/utils';
import type { CoreEditor } from 'application/editor/Editor';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { RxnArrowRenderer } from 'application/render/renderers/RxnArrowRenderer';
import { MultitailArrowRenderer } from 'application/render/renderers/MultitailArrowRenderer';
import { RxnPlusRenderer } from 'application/render/renderers/RxnPlusRenderer';
import { RxnArrow } from 'domain/entities/CoreRxnArrow';
import { RxnPlus } from 'domain/entities/CoreRxnPlus';
import { MultitailArrow } from 'domain/entities/CoreMultitailArrow';
import { RxnArrowMode } from 'domain/entities/rxnArrow';
import { Vec2 } from 'domain/entities/vec2';
import { Pool } from 'domain/entities/pool';
import { FixedPrecisionCoordinates } from 'domain/entities/fixedPrecision';
import { createPolymerEditorCanvas } from '../../../helpers/dom';

// getRenderedStructuresBbox reads only the drawing entities manager.
let mockEditorInstance: Pick<CoreEditor, 'drawingEntitiesManager'>;

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: () => mockEditorInstance,
}));

// provideEditorSettings().macroModeScale
const SCALE = 40;

function mockEditor({
  rxnArrows = [] as RxnArrow[],
  multitailArrows = [] as MultitailArrow[],
  rxnPluses = [] as RxnPlus[],
} = {}) {
  const drawingEntitiesManager = new DrawingEntitiesManager();

  rxnArrows.forEach((arrow, index) =>
    drawingEntitiesManager.rxnArrows.set(index, arrow),
  );
  multitailArrows.forEach((arrow, index) =>
    drawingEntitiesManager.multitailArrows.set(index, arrow),
  );
  rxnPluses.forEach((plus, index) =>
    drawingEntitiesManager.rxnPluses.set(index, plus),
  );

  mockEditorInstance = { drawingEntitiesManager };
}

function renderedRxnArrow(start: Vec2, end: Vec2) {
  const arrow = new RxnArrow(RxnArrowMode.OpenAngle, [start, end]);
  new RxnArrowRenderer(arrow);
  return arrow;
}

describe('getRenderedStructuresBbox', () => {
  beforeEach(() => {
    createPolymerEditorCanvas();
  });

  it('builds the box from both ends of a reaction arrow when there are no monomers', () => {
    mockEditor({
      rxnArrows: [renderedRxnArrow(new Vec2(30, 12), new Vec2(35, 10))],
    });

    expect(getRenderedStructuresBbox()).toEqual({
      left: 30 * SCALE,
      right: 35 * SCALE,
      top: 10 * SCALE,
      bottom: 12 * SCALE,
      width: 5 * SCALE,
      height: 2 * SCALE,
    });
  });

  it('includes reaction pluses', () => {
    const plus = new RxnPlus(new Vec2(50, 20));
    new RxnPlusRenderer(plus);
    mockEditor({
      rxnArrows: [renderedRxnArrow(new Vec2(30, 10), new Vec2(35, 10))],
      rxnPluses: [plus],
    });

    const bbox = getRenderedStructuresBbox();

    expect(bbox.right).toBe(50 * SCALE);
    expect(bbox.bottom).toBe(20 * SCALE);
  });

  it('includes every reference point of a multitail arrow', () => {
    const fixed = (value: number) =>
      FixedPrecisionCoordinates.fromFloatingPrecision(value);
    // spine top (10, 5), height 4, head offset (3, 2), tail length 1
    const arrow = new MultitailArrow(
      fixed(10),
      fixed(5),
      fixed(4),
      fixed(3),
      fixed(2),
      fixed(1),
      new Pool<FixedPrecisionCoordinates>(),
    );
    const renderer = new MultitailArrowRenderer(arrow);
    mockEditor({ multitailArrows: [arrow] });

    const bbox = getRenderedStructuresBbox();
    const points = renderer.selectionPoints;

    expect(bbox.left).toBe(Math.min(...points.map(({ x }) => x)));
    expect(bbox.right).toBe(Math.max(...points.map(({ x }) => x)));
    expect(bbox.top).toBe(Math.min(...points.map(({ y }) => y)));
    expect(bbox.bottom).toBe(Math.max(...points.map(({ y }) => y)));
    expect(bbox.width).toBeGreaterThan(0);
    expect(bbox.height).toBeGreaterThan(0);
  });

  it('ignores arrows that are not rendered', () => {
    mockEditor({
      rxnArrows: [
        renderedRxnArrow(new Vec2(1, 1), new Vec2(2, 1)),
        new RxnArrow(RxnArrowMode.OpenAngle, [
          new Vec2(100, 100),
          new Vec2(200, 100),
        ]),
      ],
    });

    expect(getRenderedStructuresBbox().right).toBe(2 * SCALE);
  });
});
