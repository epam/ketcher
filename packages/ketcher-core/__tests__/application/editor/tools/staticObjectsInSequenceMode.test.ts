import { vi } from 'vitest';
import { CoreEditor, EditorHistory, SequenceMode } from 'application/editor';
import { ToolName } from 'application/editor/tools/types';
import { SimpleObjectMode } from 'domain/entities/simpleObject';
import { Vec2 } from 'domain/entities/vec2';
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

const START = new Vec2(100, 100);
const END = new Vec2(200, 160);

describe('Static objects in sequence mode', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;
  let mode: SequenceMode;

  const mouse = (type: string, position: Vec2, target: Element = canvas) => {
    const event = new MouseEvent(type, { bubbles: true, button: 0 });
    Object.defineProperties(event, {
      pageX: { value: position.x },
      pageY: { value: position.y },
    });
    target.dispatchEvent(event);
  };

  const getSpacer = () =>
    canvas.querySelector('[data-element-type="spacer"] rect') as Element;

  const selectTool = (toolName: string) =>
    editor.events.selectTool.dispatch([toolName, { toolName }]);

  const draw = (target?: Element) => {
    mouse('mousedown', START, target);
    mouse('mousemove', END, target);
    mouse('mouseup', END, target);
  };

  const listenToTextEditor = () => {
    const openTextEditor = vi.fn();
    editor.events.openTextEditor.add(openTextEditor);

    return openTextEditor;
  };

  beforeEach(() => {
    canvas = createPolymerEditorCanvas();
    for (const dimension of ['width', 'height']) {
      Object.defineProperty(canvas, dimension, {
        configurable: true,
        value: { baseVal: { value: 500 } },
      });
    }
    mode = new SequenceMode();
    editor = new CoreEditor({
      canvas,
      theme: {},
      renderersContainer: createRenderersManager(polymerEditorTheme),
      mode,
    });
    editor.drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      new Vec2(5, 5),
    );
    mode.initialize(false, false, false);
  });

  afterEach(() => {
    EditorHistory.getInstance(editor).destroy();
    canvas.remove();
    vi.restoreAllMocks();
  });

  it.each([
    ['shape-ellipse', SimpleObjectMode.ellipse],
    ['shape-rectangle', SimpleObjectMode.rectangle],
    ['shape-line', SimpleObjectMode.line],
  ])('draws %s and undoes it', (toolName, shapeMode) => {
    selectTool(toolName);
    draw();

    const shapes = [...editor.drawingEntitiesManager.simpleObjects.values()];
    expect(shapes.map((shape) => shape.mode)).toEqual([shapeMode]);

    EditorHistory.getInstance(editor).undo();
    expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(0);
  });

  it('draws over a gap between symbols without turning on edit mode', () => {
    selectTool('shape-line');
    draw(getSpacer());

    expect(mode.isEditMode).toBe(false);
    expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(1);
  });

  it('leaves edit mode and keeps the chosen tool active', () => {
    mode.turnOnEditMode();

    selectTool('shape-line');

    expect(mode.isEditMode).toBe(false);
    draw();
    expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(1);
  });

  it('adds text', () => {
    const openTextEditor = listenToTextEditor();
    selectTool('text');

    mouse('click', START);
    openTextEditor.mock.calls[0][0].onSubmit('{"blocks":[]}');

    expect(editor.drawingEntitiesManager.texts.size).toBe(1);
  });

  it('leaves edit mode when a text object is opened by double click', () => {
    editor.renderersContainer.update(
      editor.drawingEntitiesManager.addText('{"blocks":[]}', new Vec2(3, 3)),
    );
    const openTextEditor = listenToTextEditor();
    editor.events.selectTool.dispatch([ToolName.selectRectangle]);
    mode.turnOnEditMode(undefined, false);
    const [text] = [...editor.drawingEntitiesManager.texts.values()];
    const target = [...canvas.querySelectorAll('*')].find(
      (element) =>
        (element as unknown as { __data__?: unknown }).__data__ ===
        text.renderer,
    );

    mouse('dblclick', START, target);

    expect(openTextEditor).toHaveBeenCalledTimes(1);
    expect(mode.isEditMode).toBe(false);
  });

  it('opens the file picker for an image', () => {
    const click = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(() => undefined);
    selectTool('images');

    mouse('click', START);

    expect(click).toHaveBeenCalledTimes(1);
  });

  it('does not draw while a sequence is edited in the RNA builder', () => {
    mode.turnOnSequenceEditInRNABuilderMode();
    selectTool('shape-line');
    draw();

    expect(editor.drawingEntitiesManager.simpleObjects.size).toBe(0);
  });

  it('keeps the position of a shape when the sequence is laid out again', () => {
    selectTool('shape-line');
    draw();
    const [shape] = [...editor.drawingEntitiesManager.simpleObjects.values()];
    const position = shape.pos.map(({ x, y }) => ({ x, y }));

    mode.initialize(false, false, true);

    expect(shape.pos.map(({ x, y }) => ({ x, y }))).toEqual(position);
  });
});
