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

  const serializeArrow = () => {
    const source = new DrawingEntitiesManager();
    source.addRxnArrow(RxnArrowMode.OpenAngle, [
      new Vec2(20, 20),
      new Vec2(24, 20),
    ]);

    return serialize(source);
  };

  const getPastedArrow = () => {
    const arrows = [...editor.drawingEntitiesManager.rxnArrows.values()];
    expect(arrows).toHaveLength(1);

    return arrows[0];
  };

  it.each([
    ['snake', () => new SnakeMode()],
    ['flex', () => new FlexMode()],
    ['sequence', () => new SequenceMode()],
  ])(
    'places a pasted arrow under the cursor in %s mode',
    async (_, createMode) => {
      createEditor(createMode());
      editor.lastCursorPosition = CURSOR;
      const scroll = vi.spyOn(editor.mode, 'scrollForView');

      await paste(serializeArrow());

      expectPosition(
        getPastedArrow().center,
        Coordinates.canvasToModel(CURSOR),
      );
      expect(scroll).not.toHaveBeenCalled();

      EditorHistory.getInstance(editor).undo();
      expect(editor.drawingEntitiesManager.rxnArrows.size).toBe(0);
    },
  );

  it('places a pasted line in the canvas center when the cursor is outside the canvas', async () => {
    createEditor(new SnakeMode());
    editor.lastCursorPosition = new Vec2(120, -30);

    await paste(serializeLine());

    expectPosition(
      getPastedLine().center,
      Coordinates.canvasToModel(new Vec2(250, 200)),
    );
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
