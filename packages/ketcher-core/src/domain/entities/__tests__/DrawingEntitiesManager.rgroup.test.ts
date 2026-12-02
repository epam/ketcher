import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import {
  RGroupAddOperation,
  RGroupMergeOperation,
} from 'domain/operations/coreRGroup/rgroup';
import { RGroup } from '../rgroup';
import { Vec2 } from '../vec2';
import type { Atom } from '../CoreAtom';
import type { RenderersManager } from 'application/render/renderers/RenderersManager';

function mockAtom(x: number, y: number): Atom {
  return { position: new Vec2(x, y) } as Atom;
}

// Stands in for RenderersManager so the add/invert cycle can be tested
// without a real D3/DOM canvas - only the methods RGroupAddOperation and
// RGroupMergeOperation actually call are needed.
function mockRenderersManager(): RenderersManager {
  return {
    addRGroup: () => {},
    deleteRGroup: () => {},
    rerenderRGroups: () => {},
  } as unknown as RenderersManager;
}

describe('DrawingEntitiesManager.addRGroup', () => {
  it('adds a single undoable operation that registers the R-group entity', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const rgroup = new RGroup({ resth: true, range: '>0', ifthen: 0 });
    const memberAtoms = [mockAtom(0, 0)];

    const command = drawingEntitiesManager.addRGroup(1, rgroup, memberAtoms);

    expect(command.operations).toHaveLength(1);
    expect(drawingEntitiesManager.rgroups.size).toBe(1);

    const [entity] = [...drawingEntitiesManager.rgroups.values()];
    expect(entity.rgroupNumber).toBe(1);
    expect(entity.rgroup).toBe(rgroup);
  });

  it('removes the entity again when the add operation is inverted (undo)', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const rgroup = new RGroup();
    const memberAtoms = [mockAtom(0, 0)];

    const command = drawingEntitiesManager.addRGroup(1, rgroup, memberAtoms);
    expect(drawingEntitiesManager.rgroups.size).toBe(1);

    const operation = command.operations[0] as RGroupAddOperation;
    operation.invert(mockRenderersManager());

    expect(drawingEntitiesManager.rgroups.size).toBe(0);
  });
});

describe('DrawingEntitiesManager.addRGroup (paste-merge)', () => {
  it('merges into the existing same-numbered definition instead of creating a duplicate, and overwrites its attributes', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const existingAtom = mockAtom(0, 0);
    drawingEntitiesManager.addRGroup(
      1,
      new RGroup({ resth: false, range: '>0', ifthen: 0 }),
      [existingAtom],
    );
    expect(drawingEntitiesManager.rgroups.size).toBe(1);

    const pastedAtom = mockAtom(5, 5);
    const command = drawingEntitiesManager.addRGroup(
      1,
      new RGroup({ resth: true, range: '1,2', ifthen: 0 }),
      [pastedAtom],
    );

    // Still a single definition entity for R1 - the paste merged rather
    // than creating a second one.
    expect(drawingEntitiesManager.rgroups.size).toBe(1);
    expect(command.operations).toHaveLength(1);
    expect(command.operations[0]).toBeInstanceOf(RGroupMergeOperation);

    const [entity] = [...drawingEntitiesManager.rgroups.values()];
    expect(entity.memberAtoms).toEqual([existingAtom, pastedAtom]);
    // The pasted definition's attributes overwrite the existing ones.
    expect(entity.rgroup.resth).toBe(true);
    expect(entity.rgroup.range).toBe('1,2');
  });

  it('undoes a merging paste back to the pre-paste fragments and attributes, and redo reproduces the merge', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const existingAtom = mockAtom(0, 0);
    drawingEntitiesManager.addRGroup(
      1,
      new RGroup({ resth: false, range: '>0', ifthen: 0 }),
      [existingAtom],
    );

    const pastedAtom = mockAtom(5, 5);
    const command = drawingEntitiesManager.addRGroup(
      1,
      new RGroup({ resth: true, range: '1,2', ifthen: 0 }),
      [pastedAtom],
    );
    const operation = command.operations[0] as RGroupMergeOperation;
    const [entity] = [...drawingEntitiesManager.rgroups.values()];

    operation.invert(mockRenderersManager());

    expect(entity.memberAtoms).toEqual([existingAtom]);
    expect(entity.rgroup.resth).toBe(false);
    expect(entity.rgroup.range).toBe('>0');

    operation.execute(mockRenderersManager());

    expect(entity.memberAtoms).toEqual([existingAtom, pastedAtom]);
    expect(entity.rgroup.resth).toBe(true);
    expect(entity.rgroup.range).toBe('1,2');
  });
});
