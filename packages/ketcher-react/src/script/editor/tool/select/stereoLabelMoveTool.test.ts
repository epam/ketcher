import {
  Atom,
  Bond,
  Box2Abs,
  ketcherProvider,
  Struct,
  Vec2,
} from 'ketcher-core';
import Editor from '../../Editor';
import closest from '../../shared/closest';
import type { StereoLabelTarget } from '../../shared/closest.types';
import { StereoLabelMoveTool } from './stereoLabelMoveTool';

const ATOM_LABEL: StereoLabelTarget = { owner: 'atoms', id: 0, kind: 'cip' };
const BOND_LABEL: StereoLabelTarget = { owner: 'bonds', id: 0, kind: 'cip' };
const ENHANCED_LABEL: StereoLabelTarget = {
  owner: 'atoms',
  id: 0,
  kind: 'enhanced',
};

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

// Tests can't draw real labels (jsdom has no text layout), so the hit-test
// is stubbed; the move, history and undo below are the real ones.
function labelUnderPointer(target: StereoLabelTarget | null) {
  return vi.spyOn(closest, 'stereoLabel').mockReturnValue(target);
}

function atomOffset(editor: Editor) {
  return editor.struct().atoms.get(0)?.cipLabelOffset;
}

function drag(tool: StereoLabelMoveTool, ...points: Vec2[]) {
  tool.mousedown(new Vec2(0, 0));
  points.forEach((point) => tool.mousemove(point));
}

// A stereo label drawn on the editor's own paper, with only its rectangle
// styled; jsdom can't lay out text, so the box is set by hand.
function drawLabel(editor: Editor, text: string) {
  const paper = editor.render.paper;
  return {
    path: paper.set(),
    text: paper.text(0, 0, text),
    rectangle: paper
      .rect(0, 0, 10, 10)
      .attr({ stroke: 'none', 'stroke-width': 1 }),
    box: new Box2Abs(0, 0, 1, 1),
  };
}

describe('StereoLabelMoveTool', () => {
  let editor: Editor;
  let tool: StereoLabelMoveTool;
  // Loading the structure is itself an undo step; count steps after it.
  let undoBefore: number;
  const addedSteps = () => editor.historySize().undo - undoBefore;

  beforeEach(() => {
    // The cast is needed: Sonar's S4325 reports it as redundant only because
    // test files are outside the package tsconfig.
    const ketcher = { changeEvent: { dispatch: vi.fn() } };
    vi.spyOn(ketcherProvider, 'getKetcher').mockReturnValue(
      ketcher as unknown as ReturnType<typeof ketcherProvider.getKetcher>, // NOSONAR
    );
    editor = createEditor();
    tool = new StereoLabelMoveTool(editor);
    undoBefore = editor.historySize().undo;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ignores a press that is not on a label', () => {
    labelUnderPointer(null);

    expect(tool.mousedown(new Vec2(0, 0))).toBe(false);
    expect(tool.isDragging()).toBe(false);
  });

  it('previews the drag without history', () => {
    labelUnderPointer(ATOM_LABEL);

    drag(tool, new Vec2(1, 0), new Vec2(2, 1));

    // Each preview replaces the last one: the offset is the total drag.
    expect([atomOffset(editor)?.x, atomOffset(editor)?.y]).toEqual([2, 1]);
    expect(addedSteps()).toBe(0);
  });

  it('adds one history step on mouseup, which undo reverts', () => {
    labelUnderPointer(ATOM_LABEL);

    drag(tool, new Vec2(1, 0), new Vec2(2, 1));
    tool.mouseup();

    expect(addedSteps()).toBe(1);
    editor.undo();
    expect(atomOffset(editor)).toBeUndefined();
    editor.redo();
    expect([atomOffset(editor)?.x, atomOffset(editor)?.y]).toEqual([2, 1]);
  });

  it('moves a bond label', () => {
    labelUnderPointer(BOND_LABEL);

    drag(tool, new Vec2(0, 1));
    tool.mouseup();

    const offset = editor.struct().bonds.get(0)?.cipLabelOffset;
    expect([offset?.x, offset?.y]).toEqual([0, 1]);
    expect(atomOffset(editor)).toBeUndefined();
  });

  it('moves an enhanced-stereo label and leaves the CIP label alone', () => {
    labelUnderPointer(ENHANCED_LABEL);
    drag(tool, new Vec2(0.5, -1));
    tool.mouseup();

    const atom = editor.struct().atoms.get(0);
    expect(atom?.stereoLabelOffset).toEqual(new Vec2(0.5, -1));
    expect(atom?.cipLabelOffset).toBeUndefined();
    expect(addedSteps()).toBe(1);
  });

  it('adds no history step for a click', () => {
    labelUnderPointer(ATOM_LABEL);

    tool.mousedown(new Vec2(0, 0));
    expect(tool.mouseup()).toBe(true);

    expect(addedSteps()).toBe(0);
  });

  it('adds no history step for a drag that ends where it started', () => {
    labelUnderPointer(ATOM_LABEL);

    drag(tool, new Vec2(1, 1), new Vec2(0, 0));
    tool.mouseup();

    expect(addedSteps()).toBe(0);
    expect(atomOffset(editor)).toBeUndefined();
  });

  it('reverts an unfinished drag on cancel, with no history', () => {
    labelUnderPointer(ATOM_LABEL);

    drag(tool, new Vec2(2, 1));
    tool.cancel();

    expect(atomOffset(editor)).toBeUndefined();
    expect(addedSteps()).toBe(0);
    expect(tool.isDragging()).toBe(false);
  });

  it('keeps the dragged move and stops when the pointer leaves the canvas', () => {
    labelUnderPointer(ATOM_LABEL);

    drag(tool, new Vec2(2, 1));
    tool.mouseLeaveClientArea();
    tool.mousemove(new Vec2(5, 5));

    expect(tool.isDragging()).toBe(false);
    expect([atomOffset(editor)?.x, atomOffset(editor)?.y]).toEqual([2, 1]);
    expect(addedSteps()).toBe(1);
  });

  describe('hover', () => {
    it('highlights the label and shows the move cursor, then restores both', () => {
      const reAtom = editor.render.ctab.atoms.get(0);
      if (!reAtom) throw new Error('Expected a ReAtom');
      reAtom.cip = drawLabel(editor, '(R)');
      const { rectangle } = reAtom.cip;
      const canvas = editor.render.paper.canvas;
      const hit = labelUnderPointer(ATOM_LABEL);

      expect(tool.mousemove(new Vec2(0, 0))).toBe(true);
      expect(rectangle.attr('stroke')).toBe(
        editor.render.options.hoverStyle.stroke,
      );
      expect(canvas.getAttribute('cursor')).toBe('move');

      hit.mockReturnValue(null);
      expect(tool.mousemove(new Vec2(3, 3))).toBe(false);
      expect(rectangle.attr('stroke')).toBe('none');
      expect(rectangle.attr('stroke-width')).toBe(1);
      expect(canvas.getAttribute('cursor')).toBeNull();
    });

    it('moves the highlight between the two labels of one atom', () => {
      const reAtom = editor.render.ctab.atoms.get(0);
      if (!reAtom) throw new Error('Expected a ReAtom');
      reAtom.cip = drawLabel(editor, '(R)');
      reAtom.stereo = drawLabel(editor, 'or1');
      const cipRectangle = reAtom.cip.rectangle;
      const stereoRectangle = reAtom.stereo.rectangle;
      const hoverStroke = editor.render.options.hoverStyle.stroke;
      const hit = labelUnderPointer(ATOM_LABEL);
      tool.mousemove(new Vec2(0, 0));

      hit.mockReturnValue(ENHANCED_LABEL);
      tool.mousemove(new Vec2(0, 1));

      expect(cipRectangle.attr('stroke')).toBe('none');
      expect(stereoRectangle.attr('stroke')).toBe(hoverStroke);
    });
  });
});
