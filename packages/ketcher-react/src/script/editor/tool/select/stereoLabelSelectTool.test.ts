import {
  Atom,
  Bond,
  CoordinateTransformation,
  ketcherProvider,
  Struct,
  Vec2,
} from 'ketcher-core';
import Editor from '../../Editor';
import closest from '../../shared/closest';
import SelectTool from './select';
import { StereoLabelSelectTool } from './stereoLabelSelectTool';

const ATOM_LABEL = { owner: 'atoms', id: 0, kind: 'cip' } as const;

function pointer(x: number, y: number) {
  return new PointerEvent('mousemove', { clientX: x, clientY: y });
}

function createEditor() {
  const struct = new Struct();
  const a1 = struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(0, 0) }));
  const a2 = struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(1, 0) }));
  struct.bonds.add(
    new Bond({ type: Bond.PATTERN.TYPE.DOUBLE, begin: a1, end: a2 }),
  );
  const editor = new Editor('1', document as unknown as HTMLElement, {}, {});
  editor.struct(struct);
  return editor;
}

describe('StereoLabelSelectTool', () => {
  let editor: Editor;
  let selectTool: StereoLabelSelectTool;
  // Loading the structure is itself an undo step; count steps after it.
  let undoBefore: number;

  const atomOffset = () => editor.struct().atoms.get(0)?.cipLabelOffset;
  const addedSteps = () => editor.historySize().undo - undoBefore;

  beforeAll(() => {
    globalThis.window.PointerEvent =
      MouseEvent as unknown as typeof PointerEvent;
  });

  beforeEach(() => {
    // The cast is needed: Sonar's S4325 reports it as redundant only because
    // test files are outside the package tsconfig.
    const ketcher = { changeEvent: { dispatch: vi.fn() } };
    vi.spyOn(ketcherProvider, 'getKetcher').mockReturnValue(
      ketcher as unknown as ReturnType<typeof ketcherProvider.getKetcher>, // NOSONAR
    );
    // jsdom has no layout: read page coordinates as model ones, and put a
    // label under the pointer instead of drawing one.
    vi.spyOn(CoordinateTransformation, 'pageToModel').mockImplementation(
      (event) => new Vec2(event.clientX, event.clientY),
    );
    vi.spyOn(closest, 'stereoLabel').mockReturnValue(ATOM_LABEL);

    editor = createEditor();
    const tool = editor.tool('select', 'rectangle');
    if (!(tool instanceof StereoLabelSelectTool)) {
      throw new TypeError(
        'Expected the editor to create a StereoLabelSelectTool',
      );
    }
    selectTool = tool;
    undoBefore = editor.historySize().undo;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is the Select tool the editor creates, and still a SelectTool', () => {
    // The rotate handle checks `instanceof SelectTool`.
    expect(selectTool).toBeInstanceOf(StereoLabelSelectTool);
    expect(selectTool).toBeInstanceOf(SelectTool);
  });

  it('moves only the label, as one history step', () => {
    const atomPositions = [...editor.struct().atoms.values()].map(
      (atom) => new Vec2(atom.pp),
    );

    selectTool.mousedown(pointer(0, 0));
    selectTool.mousemove(pointer(2, 1));
    selectTool.mouseup(pointer(2, 1));

    expect([atomOffset()?.x, atomOffset()?.y]).toEqual([2, 1]);
    expect(addedSteps()).toBe(1);
    expect(editor.selection()).toBeNull();
    expect(selectTool.isMouseDown).toBe(false);
    [...editor.struct().atoms.values()].forEach((atom, index) => {
      expect(atom.pp).toEqual(atomPositions[index]);
    });
  });

  it('leaves a press off the labels to the Select tool', () => {
    vi.mocked(closest.stereoLabel).mockReturnValue(null);
    // jsdom can't run the real handler (no layout); only the hand-off matters.
    const selectMousedown = vi
      .spyOn(SelectTool.prototype, 'mousedown')
      .mockImplementation(() => undefined);

    selectTool.mousedown(pointer(0, 0));

    expect(selectMousedown).toHaveBeenCalled();
  });

  it('does not hover a label during a select drag', () => {
    // jsdom can't run the real handlers (no layout); only the hand-off matters.
    vi.spyOn(SelectTool.prototype, 'mousedown').mockImplementation(
      () => undefined,
    );
    const selectMousemove = vi
      .spyOn(SelectTool.prototype, 'mousemove')
      .mockImplementation(() => true);
    vi.mocked(closest.stereoLabel).mockReturnValue(null);
    selectTool.mousedown(pointer(5, 5));
    selectTool.isMouseDown = true; // what the stubbed handler would set
    vi.mocked(closest.stereoLabel).mockReturnValue(ATOM_LABEL);

    selectTool.mousemove(pointer(0, 0));

    expect(selectMousemove).toHaveBeenCalled();
  });

  it('leaves no move and no history step on a tool switch mid-drag', () => {
    selectTool.mousedown(pointer(0, 0));
    selectTool.mousemove(pointer(2, 1));

    editor.tool('eraser');

    expect(atomOffset()).toBeUndefined();
    expect(addedSteps()).toBe(0);
  });

  it('keeps the redo stack when undo interrupts a drag', () => {
    selectTool.mousedown(pointer(0, 0));
    selectTool.mousemove(pointer(1, 0));
    selectTool.mouseup(pointer(1, 0));
    selectTool.mousedown(pointer(1, 0));
    selectTool.mousemove(pointer(2, 0));
    selectTool.mouseup(pointer(2, 0));
    editor.undo();
    const redoBefore = editor.historySize().redo;

    selectTool.mousedown(pointer(0, 0));
    selectTool.mousemove(pointer(5, 5));
    editor.undo();

    // The unfinished drag was reverted, not committed over the redo stack.
    expect(atomOffset()).toBeUndefined();
    expect(editor.historySize().redo).toBe(redoBefore + 1);
  });

  it('ends the drag when the pointer leaves the canvas', () => {
    selectTool.mousedown(pointer(0, 0));
    selectTool.mousemove(pointer(2, 1));

    selectTool.mouseLeaveClientArea();
    selectTool.mousemove(pointer(9, 9));
    selectTool.mouseup(pointer(9, 9));

    expect([atomOffset()?.x, atomOffset()?.y]).toEqual([2, 1]);
    expect(addedSteps()).toBe(1);
    expect(selectTool.isMouseDown).toBe(false);
  });

  it('ends the drag on mouseleave and hovers labels again afterwards', () => {
    selectTool.mousedown(pointer(0, 0));
    selectTool.mousemove(pointer(2, 1));

    selectTool.mouseleave();
    const selectMousemove = vi.spyOn(SelectTool.prototype, 'mousemove');

    expect(selectTool.mousemove(pointer(0, 0))).toBe(true);
    expect(selectMousemove).not.toHaveBeenCalled();
    expect([atomOffset()?.x, atomOffset()?.y]).toEqual([2, 1]);
    expect(addedSteps()).toBe(1);
  });
});
