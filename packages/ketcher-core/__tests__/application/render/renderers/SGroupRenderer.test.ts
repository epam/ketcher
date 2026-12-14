import { vi } from 'vitest';
import { SGroupRenderer } from 'application/render/renderers/SGroupRenderer';
import { notifyRenderComplete } from 'application/render/notifyRenderComplete';
import { Atom, SGroup, Struct, Vec2 } from 'domain/entities';
import { Peptide } from 'domain/entities/Peptide';
import { SGroupDrawingEntity } from 'domain/entities/SGroupDrawingEntity';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';
import { chemMonomerItem, peptideMonomerItem } from '../../../mock-data';
import {
  HOVER_STROKE,
  SELECTION_COLOR,
} from 'application/render/renderers/constants';
import { CoreEditor } from 'application/editor';
import { EditorHistory } from 'application/editor/EditorHistory';
import { SelectRectangle } from 'application/editor/tools/select';
import { Coordinates } from 'application/editor/shared/coordinates';
import { AtomLabel } from 'domain/constants';

vi.mock('paper', () => ({ default: { setup: vi.fn() } }));

describe('SGroupRenderer hover', () => {
  let canvas: SVGSVGElement;
  const onRenderComplete = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    notifyRenderComplete.cancel();
    window.addEventListener('renderComplete', onRenderComplete);
    canvas = createPolymerEditorCanvas();
  });

  afterEach(() => {
    canvas.remove();
    window.removeEventListener('renderComplete', onRenderComplete);
    notifyRenderComplete.cancel();
    vi.useRealTimers();
  });

  it('notifies after drawing the highlight, but not when it is already visible', () => {
    const struct = new Struct();
    const atomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0) }),
    );
    const group = new SGroup(SGroup.TYPES.SRU);
    group.atoms = [atomId];
    const monomer = new Peptide({ ...peptideMonomerItem, struct });
    const renderer = new SGroupRenderer(
      new SGroupDrawingEntity(group, monomer, 0),
    );
    renderer.show();

    const area = canvas.querySelector('[data-testid="s-group"] > rect');
    expect(area).not.toBeNull();
    area?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(canvas.querySelector(`[stroke="${HOVER_STROKE}"]`)).not.toBeNull();
    expect(onRenderComplete).not.toHaveBeenCalled();

    vi.advanceTimersByTime(250);
    expect(onRenderComplete).toHaveBeenCalledTimes(1);

    area?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    vi.advanceTimersByTime(250);
    expect(onRenderComplete).toHaveBeenCalledTimes(1);

    area?.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(250);
    expect(onRenderComplete).toHaveBeenCalledTimes(1);
  });
});

describe('detached data S-group selection', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;
  const originalGetBBox = Object.getOwnPropertyDescriptor(
    SVGElement.prototype,
    'getBBox',
  );

  beforeEach(() => {
    Object.defineProperty(SVGElement.prototype, 'getBBox', {
      configurable: true,
      value: vi.fn(() => ({ x: 0, y: 0, width: 30, height: 15 })),
    });
    canvas = createPolymerEditorCanvas();
    editor = new CoreEditor({
      theme: {},
      canvas,
      renderersContainer: createRenderersManager({
        monomer: { color: { CHEM: { regular: '#000000' } } },
      }),
    });
  });

  afterEach(() => {
    editor.destroy();
    canvas.remove();
    notifyRenderComplete.cancel();
    vi.restoreAllMocks();
    if (originalGetBBox) {
      Object.defineProperty(SVGElement.prototype, 'getBBox', originalGetBBox);
    } else {
      Reflect.deleteProperty(SVGElement.prototype, 'getBBox');
    }
  });

  function addDataGroup(absolute = true, fieldName = 'FieldName') {
    const struct = new Struct();
    const atomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0) }),
    );
    const group = new SGroup(SGroup.TYPES.DAT);
    group.atoms = [atomId];
    group.pp = new Vec2(2, 3);
    group.data.absolute = absolute;
    group.data.attached = false;
    group.data.fieldName = fieldName;
    group.data.fieldValue = 'Value';
    const monomer = new Peptide({ ...peptideMonomerItem, struct });
    editor.drawingEntitiesManager
      .addSGroup(group, monomer, 0)
      .execute(editor.renderersContainer);
    const entity = [...editor.drawingEntitiesManager.sgroups.values()][0];
    return { group, struct, entity };
  }

  function getValueElement() {
    const text = canvas.querySelector<SVGTextElement>(
      '[data-testid="s-group-label"]',
    );
    if (!text?.parentElement) {
      throw new Error('Expected the data S-group value to be rendered');
    }
    return { text, valueGroup: text.parentElement };
  }

  it.each([true, false])(
    'click-selects and moves only the value through undo/redo (absolute=%s)',
    (absolute) => {
      const { group, struct, entity } = addDataGroup(absolute);
      const { text, valueGroup } = getValueElement();
      const initialTransform = valueGroup.getAttribute('transform');
      const tool = new SelectRectangle(editor);
      const event = new MouseEvent('mousedown');
      Object.defineProperty(event, 'target', { value: text });
      tool.mousedown(event);
      expect(editor.drawingEntitiesManager.selectedEntitiesArr).toEqual([
        entity,
      ]);
      expect(valueGroup.querySelector('rect')?.getAttribute('fill')).toBe(
        SELECTION_COLOR,
      );
      expect(editor.drawingEntitiesManager.getSelectedEntitiesCenter()).toEqual(
        new Vec2(2, 3),
      );

      const move = editor.drawingEntitiesManager.moveSelectedDrawingEntities(
        new Vec2(1, -2),
      );
      const history = EditorHistory.getInstance(editor);
      history.update(move);
      editor.renderersContainer.update(move);
      expect(group.pp).toEqual(new Vec2(3, 1));
      expect(editor.drawingEntitiesManager.getSelectedEntitiesCenter()).toEqual(
        new Vec2(3, 1),
      );
      expect(valueGroup.getAttribute('transform')).not.toBe(initialTransform);
      history.undo();
      expect(group.pp).toEqual(new Vec2(2, 3));
      expect(valueGroup.getAttribute('transform')).toBe(initialTransform);
      history.redo();
      expect(group.pp).toEqual(new Vec2(3, 1));
      expect(struct.atoms.get(0)?.pp).toEqual(new Vec2(0, 0));
      expect(getValueElement().text).toBe(text);
      tool.destroy();
    },
  );

  it('highlights the structure when hovering its detached value', () => {
    addDataGroup();
    const { text, valueGroup } = getValueElement();
    text.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(canvas.querySelector(`[stroke="${HOVER_STROKE}"]`)).not.toBeNull();
    valueGroup.dispatchEvent(new MouseEvent('mouseleave'));
    expect(canvas.querySelector(`[stroke="${HOVER_STROKE}"]`)).toBeNull();
  });

  it.each(['rectangle', 'lasso'])(
    'selects the visible value center with %s at a transformed viewport',
    (selectionTool) => {
      const { entity } = addDataGroup();
      const { valueGroup } = getValueElement();
      vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(100, 50, 500, 500),
      );
      vi.spyOn(valueGroup, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(200, 100, 80, 20),
      );
      vi.spyOn(Coordinates, 'viewToCanvas').mockImplementation((point) =>
        point.scaled(0.5),
      );
      const manager = editor.drawingEntitiesManager;
      const command =
        selectionTool === 'rectangle'
          ? manager.selectIfLocatedInRectangle(
              new Vec2(60, 20),
              new Vec2(80, 40),
              [],
            )
          : manager.selectIfLocatedInPolygon(
              [
                new Vec2(60, 20),
                new Vec2(80, 20),
                new Vec2(80, 40),
                new Vec2(60, 40),
              ],
              [],
            );
      editor.renderersContainer.update(command);
      expect(manager.selectedEntitiesArr).toEqual([entity]);
    },
  );

  it('keeps hidden implicit-hydrogen groups out of selection', () => {
    const { entity } = addDataGroup(true, 'MRV_IMPLICIT_H');
    expect(canvas.querySelector('[data-testid="s-group-label"]')).toBeNull();
    expect(editor.drawingEntitiesManager.allEntitiesArray).not.toContain(
      entity,
    );
    editor.drawingEntitiesManager.selectIfLocatedInRectangle(
      new Vec2(-1000, -1000),
      new Vec2(1000, 1000),
      [],
    );
    expect(entity.selected).toBe(false);
  });

  it.each(['flip', 'rotate'])(
    'restores a mixed atom/value selection after two %s operations',
    (transformation) => {
      const { group, struct, entity } = addDataGroup();
      group.pp = new Vec2(9, 0);
      const secondAtomId = struct.atoms.add(
        new Atom({ label: 'C', pp: new Vec2(3, 0) }),
      );
      group.atoms.push(secondAtomId);
      const manager = editor.drawingEntitiesManager;
      manager
        .addAtom(new Vec2(1, 0), entity.monomer, 0, AtomLabel.C)
        .execute(editor.renderersContainer);
      manager
        .addAtom(new Vec2(3, 0), entity.monomer, secondAtomId, AtomLabel.C)
        .execute(editor.renderersContainer);
      const atoms = [...manager.atoms.values()];
      manager
        .selectDrawingEntities([...atoms, entity])
        .execute(editor.renderersContainer);
      const initialPositions = new Map(
        [...atoms, entity].map((drawingEntity) => [
          drawingEntity.id,
          new Vec2(drawingEntity.position),
        ]),
      );
      const transform = () => {
        const command =
          transformation === 'flip'
            ? manager.flipSelectedDrawingEntities('horizontal')
            : manager.rotateSelectedDrawingEntities(new Vec2(5, 0), 180);
        editor.renderersContainer.update(command);
      };

      transform();
      expect(group.pp?.x).toBeCloseTo(1);
      expect(atoms[0].position.x).toBeCloseTo(9);
      expect(atoms[1].position.x).toBeCloseTo(7);
      if (transformation === 'rotate') {
        const history = EditorHistory.getInstance(editor);
        const command = manager.createRotationHistoryCommand(initialPositions);
        history.update(command);
        editor.renderersContainer.update(command);
        history.undo();
        expect(group.pp?.x).toBeCloseTo(9);
        expect(atoms[0].position.x).toBeCloseTo(1);
        expect(atoms[1].position.x).toBeCloseTo(3);
        history.redo();
        expect(group.pp?.x).toBeCloseTo(1);
        expect(atoms[0].position.x).toBeCloseTo(9);
        expect(atoms[1].position.x).toBeCloseTo(7);
        manager
          .selectDrawingEntities([...atoms, entity])
          .execute(editor.renderersContainer);
      }
      transform();
      expect(group.pp?.x).toBeCloseTo(9);
      expect(atoms[0].position.x).toBeCloseTo(1);
      expect(atoms[1].position.x).toBeCloseTo(3);
    },
  );

  it.each([
    { transformation: 'move', expectedMonomerX: 3, expectedLabelX: 7 },
    { transformation: 'flip', expectedMonomerX: 5, expectedLabelX: 1 },
    { transformation: 'rotate', expectedMonomerX: 5, expectedLabelX: 1 },
    {
      transformation: 'rotate-about-value',
      expectedMonomerX: 9,
      expectedLabelX: 5,
    },
  ])(
    'moves a selected CHEM wrapper and its value exactly once during $transformation and undo/redo',
    ({ transformation, expectedMonomerX, expectedLabelX }) => {
      const struct = new Struct();
      const atomId = struct.atoms.add(
        new Atom({ label: 'C', pp: new Vec2(1, 0) }),
      );
      const superatom = new SGroup(SGroup.TYPES.SUP);
      superatom.atoms = [atomId];
      struct.sgroups.add(superatom);
      const group = new SGroup(SGroup.TYPES.DAT);
      group.atoms = [atomId];
      group.pp = new Vec2(5, 0);
      group.data.fieldValue = 'Value';
      const groupId = struct.sgroups.add(group);
      const manager = editor.drawingEntitiesManager;
      const isRotation = transformation.startsWith('rotate');
      manager
        .addMonomer(
          {
            ...chemMonomerItem,
            props: {
              ...chemMonomerItem.props,
              isMicromoleculeFragment: true,
            },
            struct,
          },
          new Vec2(1, 0),
        )
        .execute(editor.renderersContainer);
      const monomer = [...manager.monomers.values()][0];
      manager
        .addSGroup(group, monomer, groupId)
        .execute(editor.renderersContainer);
      const entity = [...manager.sgroups.values()][0];
      manager
        .selectDrawingEntities([monomer, entity])
        .execute(editor.renderersContainer);
      const initialPositions = new Map([
        [monomer.id, new Vec2(monomer.position)],
        [entity.id, new Vec2(entity.position)],
      ]);
      const createCommand = () => {
        if (transformation === 'move') {
          return manager.moveSelectedDrawingEntities(new Vec2(2, 0));
        }
        if (transformation === 'flip') {
          return manager.flipSelectedDrawingEntities('horizontal');
        }
        const rotationCenterX = transformation === 'rotate-about-value' ? 5 : 3;
        return manager.rotateSelectedDrawingEntities(
          new Vec2(rotationCenterX, 0),
          180,
        );
      };
      const command = createCommand();
      const history = EditorHistory.getInstance(editor);
      if (!isRotation) {
        history.update(command);
      }
      editor.renderersContainer.update(command);
      if (isRotation) {
        history.update(manager.createRotationHistoryCommand(initialPositions));
      }
      expect(monomer.position.x).toBeCloseTo(expectedMonomerX);
      expect(group.pp?.x).toBeCloseTo(expectedLabelX);
      history.undo();
      expect(monomer.position.x).toBeCloseTo(1);
      expect(group.pp?.x).toBeCloseTo(5);
      history.redo();
      expect(monomer.position.x).toBeCloseTo(expectedMonomerX);
      expect(group.pp?.x).toBeCloseTo(expectedLabelX);
    },
  );

  it('accumulates movement commands queued before rendering and undoes the complete drag', () => {
    const { group, entity } = addDataGroup();
    const manager = editor.drawingEntitiesManager;
    manager.selectDrawingEntity(entity).execute(editor.renderersContainer);
    const firstMove = manager.moveSelectedDrawingEntities(new Vec2(1, 0));
    const secondMove = manager.moveSelectedDrawingEntities(new Vec2(1, 0));
    editor.renderersContainer.update(firstMove);
    editor.renderersContainer.update(secondMove);
    expect(group.pp).toEqual(new Vec2(4, 3));
    const history = EditorHistory.getInstance(editor);
    history.update(
      manager.moveSelectedDrawingEntities(new Vec2(0, 0), new Vec2(2, 0)),
    );
    history.undo();
    expect(group.pp).toEqual(new Vec2(2, 3));
    history.redo();
    expect(group.pp).toEqual(new Vec2(4, 3));
  });

  it('flips an origin atom and detached value around their shared bounds', () => {
    const { group, entity } = addDataGroup();
    group.pp = new Vec2(4, 0);
    const manager = editor.drawingEntitiesManager;
    manager
      .addAtom(new Vec2(0, 0), entity.monomer, 0, AtomLabel.C)
      .execute(editor.renderersContainer);
    const atom = [...manager.atoms.values()][0];
    manager
      .selectDrawingEntities([atom, entity])
      .execute(editor.renderersContainer);
    expect(manager.getSelectedEntitiesCenter()).toEqual(new Vec2(2, 0));
    const command = manager.flipSelectedDrawingEntities('horizontal');
    editor.renderersContainer.update(command);
    expect(atom.position).toEqual(new Vec2(4, 0));
    expect(group.pp).toEqual(new Vec2(0, 0));
    command.invert(editor.renderersContainer);
    expect(atom.position).toEqual(new Vec2(0, 0));
    expect(group.pp).toEqual(new Vec2(4, 0));
  });

  it('removes a cleared label from selection and restores it through undo/redo', () => {
    const { entity } = addDataGroup();
    const manager = editor.drawingEntitiesManager;
    const history = EditorHistory.getInstance(editor);
    const clear = manager.deleteAllEntities();
    history.update(clear);
    editor.renderersContainer.update(clear);
    expect(manager.sgroups.has(entity.id)).toBe(false);
    expect(manager.allEntitiesArray).not.toContain(entity);
    expect(canvas.querySelector('[data-testid="s-group-label"]')).toBeNull();

    history.undo();
    expect(manager.sgroups.get(entity.id)).toBe(entity);
    expect(
      manager.allEntitiesArray.filter((item) => item === entity),
    ).toHaveLength(1);
    manager.selectDrawingEntity(entity).execute(editor.renderersContainer);
    expect(manager.selectedEntitiesArr).toEqual([entity]);
    history.redo();
    expect(manager.sgroups.has(entity.id)).toBe(false);
    expect(manager.allEntitiesArray).not.toContain(entity);
  });
});
