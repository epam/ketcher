import {
  AttachmentGroup,
  Atom,
  Bond,
  Pool,
  Render,
  Struct,
  Vec2,
} from 'ketcher-core';
import type { RaphaelSet } from 'raphael';
import Editor from '../Editor';
import RotateTool from './rotate';
import SelectTool from './select/select';
import RotateController, { getDifference } from './rotate-controller';

describe('Rotate controller', () => {
  beforeAll(() => {
    globalThis.window.PointerEvent = MouseEvent as any;
  });

  /**
   * Steps to check manually:
   * Select one atom / functional group using Select Tool
   */
  it(`hides for only one visible atom`, () => {
    const ketcherId = '1';
    const mockEditor = new Editor(
      ketcherId,
      document as unknown as HTMLElement,
      {},
      {},
    );
    const tool = () => new SelectTool(mockEditor, 'rectangle');
    const paper = vi.fn();
    const selection = () => null;
    const visibleAtoms = [1];
    const editor = {
      selection,
      tool,
      render: {
        paper,
        ctab: {
          molecule: {
            getSelectedVisibleAtoms: () => visibleAtoms,
          },
        },
      },
    };
    const controller = new RotateController(editor as any);
    controller['rotateTool'].getCenter = () => new Vec2();
    expect(tool()).toBeInstanceOf(SelectTool);
    expect(selection()).toBe(null);

    controller['show']();
    expect(paper).toHaveBeenCalledTimes(0);

    visibleAtoms.push(2);
    controller['rotateTool'].getCenter = () => new Vec2();
    expect(() => {
      controller['show']();
    }).toThrow();
  });

  /**
   * Steps to check manually:
   * 1. Select at least two atoms (then controller shows)
   * 2. click Rotate Tool
   */
  it('hides when active tool is not SelectTool', () => {
    const ketcherId = '1';
    const editor = new Editor(
      ketcherId,
      document as unknown as HTMLElement,
      {},
      {},
    );
    const NonSelectTool = new RotateTool(editor, undefined);
    const paper = vi.fn();
    const visibleAtoms = [0, 1];
    const controller = new RotateController({
      selection: () => null,
      tool: () => NonSelectTool,
      render: {
        paper,
        ctab: {
          molecule: {
            getSelectedVisibleAtoms: () => visibleAtoms,
          },
        },
      },
    } as any);
    controller['rotateTool'].getCenter = () => new Vec2();
    expect(visibleAtoms.length).toBeGreaterThan(1);

    controller['show']();

    expect(paper).toHaveBeenCalledTimes(0);
  });

  /**
   * Steps to check manually:
   * Click `zoom in` or press `Ctrl+=`
   */
  it('rerenders while zooming', () => {
    const ketcherId = '1';
    const editor = new Editor(
      ketcherId,
      document as unknown as HTMLElement,
      {},
      {},
    );
    editor.rotateController.rerender = vi.fn();

    editor.zoom(2);

    expect(editor.rotateController.rerender).toHaveBeenCalledTimes(1);
  });

  /**
   * Steps to check manually:
   * Drag handle by right mouse button
   */
  it('can be only dragged by left mouse button', () => {
    const controller = new RotateController({ selection: () => null } as any);
    const changeCrossColor = vi.fn();
    controller['cross'] = {
      attr: changeCrossColor,
    } as unknown as RaphaelSet;

    controller['dragStart']({
      buttons: 2, // Right button
      stopPropagation: () => null,
    } as unknown as MouseEvent);

    expect(changeCrossColor).toHaveBeenCalledTimes(0);
  });

  /**
   * Steps to check manually:
   * Select and move a big structure to edge of canvas,
   * then rotate it by the handle, see if center position is correct
   */
  test('center changes with `scale` and `offset`', () => {
    const controller = new RotateController({ selection: () => null } as any);
    controller['originalCenter'] = new Vec2(1, 1);
    controller['editor'].render = {
      options: {
        microModeScale: 2,
        offset: new Vec2(1, 1),
      },
    } as any;

    expect(controller['center'].x).toBe(3);
    expect(controller['center'].y).toBe(3);
  });

  it('rotates a fully selected structure with an attachment group', () => {
    const struct = new Struct();
    const firstGroupAtomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0) }),
    );
    const secondGroupAtomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(1, 0) }),
    );
    const externalAtomId = struct.atoms.add(
      new Atom({ label: 'Fe', pp: new Vec2(0.5, 1) }),
    );
    const attachmentGroupId = struct.addAttachmentGroup(
      new AttachmentGroup({
        atomIds: [firstGroupAtomId, secondGroupAtomId],
      }),
    );
    const hapticBondId = struct.bonds.add(
      new Bond({
        begin: attachmentGroupId,
        end: externalAtomId,
        type: Bond.PATTERN.TYPE.HAPTIC,
      }),
    );
    const selection = {
      attachmentGroups: [attachmentGroupId],
      atoms: [firstGroupAtomId, secondGroupAtomId, externalAtomId],
      bonds: [hapticBondId],
    };
    const selectionCenter = new Vec2(0.5, 0.5);
    const rotateTool = new RotateTool(
      {
        selection: () => selection,
        render: {
          ctab: {
            molecule: struct,
            getSelectionBoxCenter: () => selectionCenter,
          },
        },
      } as any,
      undefined,
    );

    expect(rotateTool.getCenter()).toBe(selectionCenter);
    expect(() =>
      rotateTool.mousedownHandle(new Vec2(0.5, -1), selectionCenter),
    ).not.toThrow();
  });

  it('adds test id to rotation center handle hitbox', () => {
    const cross = {
      attr: vi.fn().mockReturnThis(),
    };
    const circle = {
      attr: vi.fn().mockReturnThis(),
      node: { dataset: {} as DOMStringMap },
    };
    const crossSet = {
      push: vi.fn(),
      translate: vi.fn(),
    };

    const controller = new RotateController({ selection: () => null } as any);
    controller['originalCenter'] = new Vec2(1, 1);
    controller['editor'].render = {
      paper: {
        path: vi.fn().mockReturnValue(cross),
        circle: vi.fn().mockReturnValue(circle),
        set: vi.fn().mockReturnValue(crossSet),
      },
      options: {
        microModeScale: 1,
        offset: new Vec2(),
      } as any,
    } as Render;

    controller['drawCross']();

    expect(circle.node.dataset.testid).toBe('rotation-center-handle');
    expect(crossSet.push).toHaveBeenCalledWith(cross, circle);
  });

  it('shows half predefined degrees', () => {
    let structRotateDegree = 180;
    let predefinedDegree1 = 90;
    let predefinedDegree2 = -90;
    let predefinedDegree3 = 89;
    let predefinedDegree4 = -89;
    expect(
      getDifference(predefinedDegree1, structRotateDegree),
    ).toBeLessThanOrEqual(90);
    expect(
      getDifference(predefinedDegree2, structRotateDegree),
    ).toBeLessThanOrEqual(90);
    expect(
      getDifference(predefinedDegree3, structRotateDegree),
    ).toBeGreaterThan(90);
    expect(
      getDifference(predefinedDegree4, structRotateDegree),
    ).toBeGreaterThan(90);

    structRotateDegree = 135;
    predefinedDegree1 = 45;
    predefinedDegree2 = -135;
    predefinedDegree3 = 44;
    predefinedDegree4 = -134;
    expect(
      getDifference(predefinedDegree1, structRotateDegree),
    ).toBeLessThanOrEqual(90);
    expect(
      getDifference(predefinedDegree2, structRotateDegree),
    ).toBeLessThanOrEqual(90);
    expect(
      getDifference(predefinedDegree3, structRotateDegree),
    ).toBeGreaterThan(90);
    expect(
      getDifference(predefinedDegree4, structRotateDegree),
    ).toBeGreaterThan(90);

    structRotateDegree = -135;
    predefinedDegree1 = -45;
    predefinedDegree2 = 135;
    predefinedDegree3 = -44;
    predefinedDegree4 = 134;
    expect(
      getDifference(predefinedDegree1, structRotateDegree),
    ).toBeLessThanOrEqual(90);
    expect(
      getDifference(predefinedDegree2, structRotateDegree),
    ).toBeLessThanOrEqual(90);
    expect(
      getDifference(predefinedDegree3, structRotateDegree),
    ).toBeGreaterThan(90);
    expect(
      getDifference(predefinedDegree4, structRotateDegree),
    ).toBeGreaterThan(90);
  });

  /**
   * Steps to check manually:
   * 1. Press 'Escape' while rotating
   * 2. Undo
   */
  it(`cancels rotation without modifying history stack`, () => {
    const ketcherId = '1';
    const editor = new Editor(
      ketcherId,
      document as unknown as HTMLElement,
      {},
      {},
    );
    editor.render.ctab.molecule.getSelectedVisibleAtoms = () => [];
    editor.rotateController['rotateTool'].dragCtx = {
      action: { operations: [], perform: () => undefined },
    } as unknown as RotateTool['dragCtx'];
    editor.rotateController.isRotating = true;
    const updateRender = vi.spyOn(editor.render, 'update');

    editor.rotateController.revert();
    const selectTool = new SelectTool(editor, 'rectangle');
    selectTool.mouseup(new PointerEvent('mouseup'));

    expect(updateRender).toHaveBeenCalled();
    expect(selectTool.isMouseDown).toBe(false);

    expect(editor.historyStack).toHaveLength(0);
  });

  describe('when only bonds are selected', () => {
    // Clicking bonds selects the bonds alone, without their atoms;
    // the explicit selection adds the atoms each bond connects
    const bondAtoms = (bonds: number[]) =>
      bonds.flatMap((bondId) => [bondId * 10, bondId * 10 + 1]);
    const getSelectedVisibleAtoms = (selection: { atoms?: number[] } | null) =>
      selection?.atoms ?? [];

    const createController = (bonds: number[]) => {
      const updateFloatingTools = vi.fn();
      const editor = {
        selection: () => ({ bonds }),
        explicitSelected: () => ({ bonds, atoms: bondAtoms(bonds) }),
        // @ts-ignore
        tool: () => new SelectTool(),
        event: { updateFloatingTools: { dispatch: updateFloatingTools } },
        render: {
          options: { microModeScale: 1, offset: new Vec2(), zoom: 1 },
          viewBox: { minX: 0, minY: 0 },
          ctab: { molecule: { getSelectedVisibleAtoms } },
        },
      };
      const controller = new RotateController(editor as any);
      // @ts-ignore
      controller.rotateTool.getCenter = () => new Vec2(1, 1);
      // @ts-ignore
      controller.drawBoundingRect = vi.fn(() => 0);
      // @ts-ignore
      controller.drawHandle = vi.fn();

      return { controller, updateFloatingTools };
    };

    it('frames the atoms of the bonds without the rotation handle (#4152)', () => {
      const { controller, updateFloatingTools } = createController([0, 6]);

      // @ts-ignore
      controller.show();

      // @ts-ignore
      expect(controller.drawBoundingRect).toHaveBeenCalledWith(
        bondAtoms([0, 6]),
        undefined,
        undefined,
        undefined,
        [0, 6],
        undefined,
      );
      expect(updateFloatingTools).toHaveBeenCalledWith(
        expect.objectContaining({ visible: true }),
      );
      // @ts-ignore
      expect(controller.drawHandle).not.toHaveBeenCalled();
    });

    it('hides for only one bond, like for only one atom', () => {
      const { controller, updateFloatingTools } = createController([0]);

      // @ts-ignore
      controller.show();

      // @ts-ignore
      expect(controller.drawBoundingRect).not.toHaveBeenCalled();
      expect(updateFloatingTools).not.toHaveBeenCalled();
    });

    it('centers the rotation on the atoms of the bonds', () => {
      const atomsCenter = new Vec2(2, 3);
      const getSelectionBoxCenter = vi.fn(() => atomsCenter);
      const rotateTool = new RotateTool({
        selection: () => ({ bonds: [0, 6] }),
        explicitSelected: () => ({ bonds: [0, 6], atoms: bondAtoms([0, 6]) }),
        render: {
          ctab: {
            getSelectionBoxCenter,
            molecule: { getSelectedVisibleAtoms, bonds: new Pool() },
          },
        },
      } as any);

      expect(rotateTool.getCenter()).toBe(atomsCenter);
      expect(getSelectionBoxCenter).toHaveBeenCalledWith(
        expect.objectContaining({ atoms: bondAtoms([0, 6]) }),
      );
    });
  });
});
