import { select } from 'd3';
import { ZoomTool } from 'application/editor/tools/Zoom';
import { MultitailArrowRenderer } from 'application/render/renderers/MultitailArrowRenderer';
import { RxnArrowRenderer } from 'application/render/renderers/RxnArrowRenderer';
import { RxnPlusRenderer } from 'application/render/renderers/RxnPlusRenderer';
import { SELECTION_COLOR } from 'application/render/renderers/constants';
import { MultitailArrow } from 'domain/entities/CoreMultitailArrow';
import { RxnArrow } from 'domain/entities/CoreRxnArrow';
import { RxnPlus } from 'domain/entities/CoreRxnPlus';
import { MultitailArrow as MicroMultitailArrow } from 'domain/entities/multitailArrow';
import { RxnArrowMode } from 'domain/entities/rxnArrow';
import { Vec2 } from 'domain/entities/vec2';

vi.mock('application/editor/editorSettings', () => ({
  provideEditorSettings: () => ({ macroModeScale: 40, microModeScale: 40 }),
}));

const createRenderers = {
  arrow: () =>
    new RxnArrowRenderer(
      new RxnArrow(RxnArrowMode.OpenAngle, [new Vec2(0, 0), new Vec2(2, 0)]),
    ),
  plus: () => new RxnPlusRenderer(new RxnPlus(new Vec2(1, 1))),
  'multi-tail arrow': () =>
    new MultitailArrowRenderer(
      MultitailArrow.fromKet(
        MicroMultitailArrow.fromTwoPoints(
          new Vec2(0, 0),
          new Vec2(3, 3),
        ).toKetNode(),
      ),
    ),
};

describe('reaction symbol selection', () => {
  let canvas: SVGGElement;

  beforeEach(() => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    canvas = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    svg.append(canvas);
    document.body.append(svg);
    vi.spyOn(ZoomTool, 'instance', 'get').mockReturnValue({
      canvas: select(canvas),
      canvasWrapper: select(svg),
    } as unknown as ZoomTool);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it.each(Object.entries(createRenderers))(
    'leaves no highlight after a twice selected %s is removed',
    (_name, createRenderer) => {
      const renderer = createRenderer();
      const getHighlights = () =>
        canvas.querySelectorAll(`[fill="${SELECTION_COLOR}"]`);

      renderer.drawingEntity.turnOnSelection();
      renderer.show();
      renderer.drawSelection();
      expect(getHighlights()).toHaveLength(1);

      renderer.remove();
      expect(getHighlights()).toHaveLength(0);
    },
  );
});
