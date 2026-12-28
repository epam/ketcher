import { vi } from 'vitest';
import {
  CoreEditor,
  EditorHistory,
  FlexMode,
  SequenceMode,
  SnakeMode,
} from 'application/editor';
import type { BaseMode } from 'application/editor/modes/BaseMode';
import { Coordinates } from 'application/editor/shared/coordinates';
import { ToolName } from 'application/editor/tools/types';
import { Struct } from 'domain/entities';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { RxnArrowMode } from 'domain/entities/rxnArrow';
import { SimpleObjectMode } from 'domain/entities/simpleObject';
import { Vec2 } from 'domain/entities/vec2';
import { KetSerializer } from 'domain/serializers';
import { PLAIN_TEXT_MIME_TYPE } from 'utilities';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';
import { peptideMonomerItem, polymerEditorTheme } from '../../../mock-data';

globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));
SVGElement.prototype.getBBox = vi
  .fn()
  .mockReturnValue({ x: 0, y: 0, width: 12, height: 12 });

const LINE: [Vec2, Vec2] = [new Vec2(20, 20), new Vec2(24, 22)];
const CURSOR = new Vec2(200, 120);

const serialize = (manager: DrawingEntitiesManager) =>
  new KetSerializer().serialize(new Struct(), manager);

const serializeLine = () => {
  const source = new DrawingEntitiesManager();
  source.addSimpleObject(SimpleObjectMode.line, LINE);

  return serialize(source);
};

describe('Pasting static objects', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;

  const createEditor = (mode: BaseMode) => {
    editor = new CoreEditor({
      canvas,
      theme: {},
      renderersContainer: createRenderersManager(polymerEditorTheme),
      mode,
    });
    editor.mode.initialize();
    vi.spyOn(editor.zoomTool, 'canvasWrapperSize', 'get').mockReturnValue({
      width: 500,
      height: 400,
    });
  };

  const paste = (ket: string) =>
    editor.mode.pasteFromClipboard({ [PLAIN_TEXT_MIME_TYPE]: ket } as never);

  const moveCursor = (position: Vec2) => {
    editor.lastCursorPosition = position;
    editor.selectedTool?.mousemove?.(new MouseEvent('mousemove'));
  };

  const getRenderedLines = () => [
    ...canvas.querySelectorAll('[data-testid="simple-object"]'),
  ];

  const getRenderedLineCenter = () => {
    const line = canvas.querySelector('[data-testid="simple-object"] line');
    const get = (name: string) => Number(line?.getAttribute(name));

    return {
      x: (get('x1') + get('x2')) / 2,
      y: (get('y1') + get('y2')) / 2,
    };
  };

  const getPastedLine = () => {
    const lines = [...editor.drawingEntitiesManager.simpleObjects.values()];
    expect(lines).toHaveLength(1);

    return lines[0];
  };

  const expectPosition = (actual: Vec2, expected: Vec2) => {
    expect(actual.x).toBeCloseTo(expected.x);
    expect(actual.y).toBeCloseTo(expected.y);
  };

  beforeEach(() => {
    canvas = createPolymerEditorCanvas();
    for (const dimension of ['width', 'height']) {
      Object.defineProperty(canvas, dimension, {
        configurable: true,
        value: { baseVal: { value: 500 } },
      });
    }
  });

  afterEach(() => {
    EditorHistory.getInstance(editor).destroy();
    canvas.remove();
  });

  it.each([
    ['snake', () => new SnakeMode()],
    ['flex', () => new FlexMode()],
    ['sequence', () => new SequenceMode()],
  ])(
    'moves a pasted line with the cursor and places it on click in %s mode',
    async (_, createMode) => {
      createEditor(createMode());
      const scroll = vi.spyOn(editor.mode, 'scrollForView');

      await paste(serializeLine());

      expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(0);
      expect(getRenderedLines()).toHaveLength(1);

      moveCursor(new Vec2(80, 40));
      expect(getRenderedLines()).toHaveLength(1);
      expect(getRenderedLineCenter()).toEqual({ x: 80, y: 40 });

      moveCursor(CURSOR);
      editor.selectedTool?.mouseup?.(new MouseEvent('mouseup'));

      const line = getPastedLine();
      expectPosition(line.center, Coordinates.canvasToModel(CURSOR));
      expect(line.selected).toBe(true);
      expect(getRenderedLines()).toHaveLength(1);
      expect(scroll).not.toHaveBeenCalled();

      EditorHistory.getInstance(editor).undo();
      expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(0);
      expect(getRenderedLines()).toHaveLength(0);

      EditorHistory.getInstance(editor).redo();
      expectPosition(getPastedLine().center, Coordinates.canvasToModel(CURSOR));
    },
  );

  it.each([
    ['at the cursor', 'over', new Vec2(120, 90), { x: 120, y: 90 }],
    ['in the canvas center', 'outside', new Vec2(120, -30), { x: 250, y: 200 }],
  ])(
    'first shows the pasted line %s when the cursor is %s the canvas',
    async (_, __, cursor, expected) => {
      createEditor(new SnakeMode());
      editor.lastCursorPosition = cursor;

      await paste(serializeLine());

      expect(getRenderedLineCenter()).toEqual(expected);
    },
  );

  it('hides the pasted line outside the canvas and shows it again on return', async () => {
    createEditor(new SnakeMode());
    await paste(serializeLine());

    editor.selectedTool?.mouseLeaveClientArea?.(new MouseEvent('mouseleave'));
    expect(getRenderedLines()).toHaveLength(0);

    moveCursor(CURSOR);
    expect(getRenderedLines()).toHaveLength(1);
  });

  it('keeps a pasted arrow under the cursor while the cursor moves', async () => {
    createEditor(new FlexMode());
    const source = new DrawingEntitiesManager();
    source.addRxnArrow(RxnArrowMode.OpenAngle, [
      new Vec2(20, 20),
      new Vec2(24, 20),
    ]);

    await paste(serialize(source));
    moveCursor(new Vec2(80, 40));
    moveCursor(CURSOR);
    editor.selectedTool?.mouseup?.(new MouseEvent('mouseup'));

    const arrows = [...editor.drawingEntitiesManager.rxnArrows.values()];
    expect(arrows).toHaveLength(1);
    expectPosition(arrows[0].center, Coordinates.canvasToModel(CURSOR));
  });

  it('discards the pasted line when another tool is selected', async () => {
    createEditor(new SnakeMode());
    await paste(serializeLine());

    editor.events.selectTool.dispatch([ToolName.selectRectangle]);

    expect(getRenderedLines()).toHaveLength(0);
    expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(0);
  });

  it('keeps a line copied with a monomer near the existing monomers in snake mode', async () => {
    createEditor(new SnakeMode());
    const source = new DrawingEntitiesManager();
    source.addMonomer(peptideMonomerItem, new Vec2(20, 18));
    source.addSimpleObject(SimpleObjectMode.line, LINE);
    editor.renderersContainer.update(
      editor.drawingEntitiesManager.addMonomer(
        peptideMonomerItem,
        new Vec2(5, 5),
      ),
    );

    const scroll = vi.spyOn(editor.mode, 'scrollForView');

    await paste(serialize(source));

    expect(scroll).toHaveBeenCalledOnce();
    expect(editor.drawingEntitiesManager.monomers.size).toBe(2);
    expectPosition(getPastedLine().center, new Vec2(7, 8));
  });
});
