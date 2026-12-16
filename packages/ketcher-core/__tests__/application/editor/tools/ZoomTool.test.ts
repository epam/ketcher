import { vi } from 'vitest';
import { CoreEditor } from 'application/editor';
import { coreEditorTheme, polymerEditorTheme } from '../../../mock-data';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';
import ZoomTool from 'application/editor/tools/Zoom';

const makeRect = (left: number, top: number, width: number, height: number) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  }) as DOMRect;

const mockGetBoundingClientRect = (element: Element, rect: DOMRect) => {
  Object.defineProperty(element, 'getBoundingClientRect', {
    value: () => rect,
    configurable: true,
  });
};

describe('Zoom Tool', () => {
  let canvas: SVGSVGElement;
  let button;
  const zoomed = vi.fn();

  beforeEach(() => {
    document.body.innerHTML = '';
    zoomed.mockClear();
    globalThis.SVGElement.prototype.getBBox = () =>
      ({
        width: 20,
        height: 30,
      }) as DOMRect;
    canvas = createPolymerEditorCanvas();
    Object.defineProperty(canvas, 'width', {
      value: {
        baseVal: {
          value: 100,
        },
      },
    });
    Object.defineProperty(canvas, 'height', {
      value: {
        baseVal: {
          value: 100,
        },
      },
    });
    button = document.createElement('button');
    button.setAttribute('class', 'zoom-in');
    document.body.appendChild(button);
  });

  it('should zoom in when scroll mouse wheel up and press CTRL', () => {
    vi.spyOn(ZoomTool.prototype, 'zoomAction').mockImplementation(zoomed);

    // @ts-expect-error TS6133: Instantiated for side effects (singleton registration)
    const _editor = new CoreEditor({
      theme: coreEditorTheme,
      canvas,
      renderersContainer: createRenderersManager(polymerEditorTheme),
    });
    canvas.dispatchEvent(
      new WheelEvent('wheel', { deltaY: 60, ctrlKey: true }),
    );
    expect(zoomed).toHaveBeenCalled();
  });

  describe('drawScrollBars', () => {
    beforeEach(() => {
      vi.spyOn(ZoomTool.prototype, 'zoomAction').mockImplementation(zoomed);
      // @ts-expect-error TS6133: Instantiated for side effects (singleton registration)
      const _editor = new CoreEditor({
        theme: coreEditorTheme,
        canvas,
        renderersContainer: createRenderersManager(polymerEditorTheme),
      });
    });

    it('should remove scrollbar rects when canvas returns to initial position', () => {
      const drawnStructures = canvas.querySelector(
        '.drawn-structures',
      ) as SVGGElement;
      drawnStructures.appendChild(
        document.createElementNS('http://www.w3.org/2000/svg', 'g'),
      );

      mockGetBoundingClientRect(canvas, makeRect(0, 0, 100, 100));
      mockGetBoundingClientRect(drawnStructures, makeRect(-20, 0, 140, 100));

      ZoomTool.instance.drawScrollBars();

      expect(canvas.querySelectorAll('rect[data-testid$="-bar"]').length).toBe(
        1,
      );

      mockGetBoundingClientRect(drawnStructures, makeRect(0, 0, 100, 100));

      ZoomTool.instance.drawScrollBars();

      expect(canvas.querySelectorAll('rect[data-testid$="-bar"]').length).toBe(
        0,
      );
    });

    it('draws the horizontal scrollbar at the bottom edge of the canvas, the same distance as the vertical one from the right edge', () => {
      const drawnStructures = canvas.querySelector(
        '.drawn-structures',
      ) as SVGGElement;
      drawnStructures.appendChild(
        document.createElementNS('http://www.w3.org/2000/svg', 'g'),
      );

      mockGetBoundingClientRect(canvas, makeRect(0, 0, 200, 100));
      // The structures overflow the canvas both horizontally and vertically
      mockGetBoundingClientRect(drawnStructures, makeRect(-20, -20, 260, 160));

      ZoomTool.instance.drawScrollBars();

      const horizontalBar = canvas.querySelector(
        'rect[data-testid="horizontal-bar"]',
      ) as SVGRectElement;
      const verticalBar = canvas.querySelector(
        'rect[data-testid="vertical-bar"]',
      ) as SVGRectElement;
      const horizontalBarBottom =
        Number(horizontalBar.getAttribute('y')) +
        Number(horizontalBar.getAttribute('height'));
      const verticalBarRight =
        Number(verticalBar.getAttribute('x')) +
        Number(verticalBar.getAttribute('width'));

      expect(horizontalBarBottom).toBe(100);
      expect(verticalBarRight).toBe(200);
    });
  });
});
