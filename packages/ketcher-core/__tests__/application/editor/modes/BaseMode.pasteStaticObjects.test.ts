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
import { EditorType } from 'application/editor/editor.types';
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

const IMAGE = `data:image/png;base64,${'A'.repeat(160)}`;
const TEXT_BOX = [
  new Vec2(20, 20),
  new Vec2(20, 20.3),
  new Vec2(20.3, 20.3),
  new Vec2(20.3, 20),
];
const TEXT = JSON.stringify({
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'abc', format: 0 }],
      },
    ],
  },
});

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

  const createCanvas = () => {
    const element = createPolymerEditorCanvas();
    for (const dimension of ['width', 'height']) {
      Object.defineProperty(element, dimension, {
        configurable: true,
        value: { baseVal: { value: 500 } },
      });
    }

    return element;
  };

  beforeEach(() => {
    canvas = createCanvas();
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

  const getPreview = () =>
    canvas.querySelector(
      '.transient-views-layer [data-testid="paste-preview"]',
    );

  const getPreviewLineCenter = () => {
    const line = getPreview()?.querySelector(
      '[data-testid="simple-object"] line',
    );
    const get = (name: string) => Number(line?.getAttribute(name));

    return { x: (get('x1') + get('x2')) / 2, y: (get('y1') + get('y2')) / 2 };
  };

  const mouse = (type: string, position: Vec2, target: Element = canvas) => {
    const event = new MouseEvent(type, { bubbles: true, button: 0 });
    Object.defineProperties(event, {
      pageX: { value: position.x },
      pageY: { value: position.y },
    });
    target.dispatchEvent(event);
  };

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
      expect(getPreviewLineCenter()).toEqual({ x: 250, y: 200 });

      mouse('mousemove', new Vec2(80, 40));
      expect(getPreviewLineCenter()).toEqual({ x: 80, y: 40 });
      expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(0);

      mouse('mousemove', CURSOR);
      mouse('mouseup', CURSOR);

      const line = getPastedLine();
      expectPosition(line.center, Coordinates.canvasToModel(CURSOR));
      expect(line.selected).toBe(true);
      expect(getPreview()).toBeNull();
      expect(scroll).not.toHaveBeenCalled();

      EditorHistory.getInstance(editor).undo();
      expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(0);

      EditorHistory.getInstance(editor).redo();
      expectPosition(getPastedLine().center, Coordinates.canvasToModel(CURSOR));
    },
  );

  const textAndImage: [string, (source: DrawingEntitiesManager) => void][] = [
    [
      'text',
      (source) => source.addText(TEXT, TEXT_BOX[0], undefined, TEXT_BOX),
    ],
    ['image', (source) => source.addImage(IMAGE, LINE)],
    [
      'arrow',
      (source) =>
        source.addRxnArrow(RxnArrowMode.OpenAngle, [
          new Vec2(20, 20),
          new Vec2(24, 20),
        ]),
    ],
  ];
  const modes: (() => BaseMode)[] = [
    () => new SnakeMode(),
    () => new FlexMode(),
    () => new SequenceMode(),
  ];

  it.each(textAndImage)(
    'moves a pasted %s with the cursor and places it on click in every mode',
    async (_, addTo) => {
      const source = new DrawingEntitiesManager();
      addTo(source);
      const ket = serialize(source);

      for (const createMode of modes) {
        createEditor(createMode());
        await paste(ket);
        mouse('mousemove', new Vec2(80, 40));

        expect(getPreview()?.childElementCount).toBe(1);
        expect(editor.drawingEntitiesManager.allEntities).toHaveLength(0);

        mouse('mousemove', CURSOR);
        mouse('mouseup', CURSOR);

        const placed = editor.drawingEntitiesManager.allEntitiesArray;
        expect(placed).toHaveLength(1);
        expectPosition(placed[0].center, Coordinates.canvasToModel(CURSOR));
        expect(getPreview()).toBeNull();

        EditorHistory.getInstance(editor).undo();
        expect(editor.drawingEntitiesManager.allEntities).toHaveLength(0);
        EditorHistory.getInstance(editor).destroy();
        canvas.remove();
        canvas = createCanvas();
      }
    },
  );

  it('does not shift pasted text on the first mouse move', async () => {
    createEditor(new FlexMode());
    const source = new DrawingEntitiesManager();
    source.addText(TEXT, TEXT_BOX[0], undefined, TEXT_BOX);
    const getTextPosition = () => {
      const text = getPreview()?.querySelector('text');

      return [text?.getAttribute('x'), text?.getAttribute('y')].map(Number);
    };
    mouse('mousemove', CURSOR);

    await paste(serialize(source));
    const [x, y] = getTextPosition();
    mouse('mousemove', CURSOR);

    expect(getTextPosition()[0]).toBeCloseTo(x);
    expect(getTextPosition()[1]).toBeCloseTo(y);
  });

  it('shows the preview at the cursor right after the paste', async () => {
    createEditor(new FlexMode());
    mouse('mousemove', CURSOR);

    await paste(serializeLine());

    expect(getPreviewLineCenter()).toEqual({ x: CURSOR.x, y: CURSOR.y });
  });

  it.each([
    ['left', new Vec2(-10, 100)],
    ['right', new Vec2(510, 100)],
    ['top', new Vec2(100, -10)],
    ['bottom', new Vec2(100, 410)],
  ])(
    'shows the preview in the canvas center when the cursor is outside the %s edge',
    async (_, position) => {
      createEditor(new FlexMode());
      mouse('mousemove', position, document.body);

      await paste(serializeLine());

      expect(getPreviewLineCenter()).toEqual({ x: 250, y: 200 });
    },
  );

  it('keeps a pasted arrow under the cursor while the cursor moves', async () => {
    createEditor(new FlexMode());

    await paste(serializeArrow());
    mouse('mousemove', new Vec2(80, 40));
    mouse('mousemove', new Vec2(90, 50));
    mouse('mousemove', CURSOR);
    mouse('mouseup', CURSOR);

    expectPosition(getPastedArrow().center, Coordinates.canvasToModel(CURSOR));
  });

  it('hides the preview outside the canvas and shows it again on return', async () => {
    createEditor(new SnakeMode());
    await paste(serializeLine());

    canvas.dispatchEvent(new MouseEvent('mouseleave'));
    expect(getPreview()).toBeNull();

    mouse('mousemove', new Vec2(30, 30), document.body);
    expect(getPreview()).toBeNull();

    mouse('mousemove', CURSOR);
    expect(getPreviewLineCenter()).toEqual({ x: CURSOR.x, y: CURSOR.y });
  });

  it('does not place the preview on a mouseup outside the canvas', async () => {
    createEditor(new FlexMode());
    await paste(serializeLine());

    mouse('mouseup', CURSOR, document.body);

    expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(0);
    expect(editor.staticObjectsPastePreview.isActive).toBe(true);
  });

  it.each([
    [
      'Esc is pressed',
      () => {
        editor._type = EditorType.Macromolecules;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      },
    ],
    [
      'another tool is selected',
      () => editor.events.selectTool.dispatch([ToolName.selectRectangle]),
    ],
    ['undo is called', () => editor.events.selectHistory.dispatch('undo')],
  ])('discards the preview when %s', async (_, discard) => {
    createEditor(new FlexMode());
    await paste(serializeLine());

    discard();
    mouse('mousemove', CURSOR);
    mouse('mouseup', CURSOR);

    expect(getPreview()).toBeNull();
    expect(editor.staticObjectsPastePreview.isActive).toBe(false);
    expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(0);
  });

  it('does not pass the placing click to the previously active tool', async () => {
    createEditor(new FlexMode());
    editor.events.selectSelectionTool.add(() =>
      editor.events.selectTool.dispatch([ToolName.selectRectangle]),
    );
    editor.events.selectTool.dispatch([ToolName.text]);
    const openTextEditor = vi.fn();
    editor.events.openTextEditor.add(openTextEditor);
    await paste(serializeLine());

    mouse('mousedown', CURSOR);
    mouse('mouseup', CURSOR);
    mouse('click', CURSOR);

    expect(getPastedLine().selected).toBe(true);
    expect(openTextEditor).not.toHaveBeenCalled();
  });

  it('does not turn on sequence edit mode when placed between symbols', async () => {
    const mode = new SequenceMode();
    createEditor(mode);
    editor.drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      new Vec2(5, 5),
    );
    mode.initialize(false, false, false);
    const getSpacer = () =>
      canvas.querySelector('[data-element-type="spacer"] rect') as Element;
    await paste(serializeLine());

    mouse('mousedown', CURSOR, getSpacer());
    expect(mode.isEditMode).toBe(false);
    mouse('mouseup', CURSOR, getSpacer());

    expect(getPastedLine().selected).toBe(true);

    mouse('mousedown', CURSOR, getSpacer());
    expect(mode.isEditMode).toBe(true);
  });

  it('leaves sequence edit mode and shows the preview', async () => {
    const mode = new SequenceMode();
    createEditor(mode);
    editor.drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      new Vec2(5, 5),
    );
    mode.turnOnEditMode();
    const onError = vi.fn();
    editor.events.error.add(onError);

    await paste(serializeLine());

    expect(onError).not.toHaveBeenCalled();
    expect(mode.isEditMode).toBe(false);
    expect(getPreview()).not.toBeNull();
  });

  it('discards the preview when a structure is pasted', async () => {
    createEditor(new FlexMode());
    await paste(serializeLine());
    const source = new DrawingEntitiesManager();
    source.addMonomer(peptideMonomerItem, new Vec2(20, 18));

    await paste(serialize(source));

    expect(getPreview()).toBeNull();
    expect(editor.staticObjectsPastePreview.isActive).toBe(false);
    expect(editor.drawingEntitiesManager.monomers.size).toBe(1);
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
