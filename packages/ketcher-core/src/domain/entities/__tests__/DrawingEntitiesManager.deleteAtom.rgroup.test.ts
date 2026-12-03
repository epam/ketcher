import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import { RGroup } from '../rgroup';
import { Atom } from '../CoreAtom';
import { Vec2 } from '../vec2';
import type { BaseMonomer } from '../BaseMonomer';
import { AtomLabel } from 'domain/constants';
import type { RenderersManager } from 'application/render/renderers/RenderersManager';

// deleteAtomFromMoleculeStruct (AtomDeleteOperation.execute) only reads
// atom.monomer.monomerItem.struct.atoms/bonds, and warns+no-ops when the
// atom isn't found there - a bare Map stand-in is enough, no real Chem
// monomer needed.
function mockAtom(x: number, y: number): Atom {
  const monomer = {
    monomerItem: { struct: { atoms: new Map(), bonds: new Map() } },
  } as unknown as BaseMonomer;

  return new Atom(new Vec2(x, y), monomer, 0, AtomLabel.C);
}

// Every delete-side operation involved (AtomDeleteOperation,
// RGroupMemberAtomRemoveOperation, RGroupAttachmentPointDeleteOperation) is
// lazy: the change model only runs inside execute()/invert(), mirroring how
// `Command.execute`/`Command.invert` are actually driven by
// `RenderersManager.update` in the running app - only the methods those
// operations call are needed here, no live D3/DOM canvas.
function mockRenderersManager(): RenderersManager {
  return {
    addAtom: () => {},
    deleteAtom: () => {},
    rerenderSGroups: () => {},
    rerenderRGroups: () => {},
    addRGroupAttachmentPoint: () => {},
    deleteRGroupAttachmentPoint: () => {},
    reinitializeViewModel: () => {},
    runPostRenderMethods: () => {},
  } as unknown as RenderersManager;
}

/**
 * Regression test for the confirmed blocker: deleting an atom that owns an
 * R-group definition membership or an R-group attachment point used to
 * leave `RGroupDrawingEntity.memberAtoms` / `RGroupAttachmentPointDrawingEntity.atom`
 * pointing at the deleted atom, so `rerenderRGroups()` kept redrawing the
 * bracket/marker from a nonexistent atom's position.
 */
describe('DrawingEntitiesManager.deleteAtom detaches R-group references', () => {
  it('removes the deleted atom from an R-group definition it belonged to', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const memberAtom = mockAtom(0, 0);
    const otherMemberAtom = mockAtom(2, 0);
    drawingEntitiesManager.addRGroup(1, new RGroup(), [
      memberAtom,
      otherMemberAtom,
    ]);
    const [rgroupDrawingEntity] = [...drawingEntitiesManager.rgroups.values()];

    const command = drawingEntitiesManager.deleteDrawingEntity(
      memberAtom,
      false,
    );
    command.execute(mockRenderersManager());

    expect(rgroupDrawingEntity.memberAtoms).toEqual([otherMemberAtom]);
  });

  it('restores the removed member atom on undo', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const memberAtom = mockAtom(0, 0);
    drawingEntitiesManager.addRGroup(1, new RGroup(), [memberAtom]);
    const [rgroupDrawingEntity] = [...drawingEntitiesManager.rgroups.values()];

    const command = drawingEntitiesManager.deleteDrawingEntity(
      memberAtom,
      false,
    );
    command.execute(mockRenderersManager());
    expect(rgroupDrawingEntity.memberAtoms).toEqual([]);

    command.invert(mockRenderersManager());

    expect(rgroupDrawingEntity.memberAtoms).toEqual([memberAtom]);
  });

  it('deletes an R-group attachment point owned by the deleted atom', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const atom = mockAtom(0, 0);
    drawingEntitiesManager.addRGroupAttachmentPoint(atom, 'primary');
    expect(drawingEntitiesManager.rgroupAttachmentPoints.size).toBe(1);

    const command = drawingEntitiesManager.deleteDrawingEntity(atom, false);
    command.execute(mockRenderersManager());

    expect(drawingEntitiesManager.rgroupAttachmentPoints.size).toBe(0);
  });

  it('leaves other R-group definitions and attachment points untouched', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const deletedAtom = mockAtom(0, 0);
    const unrelatedAtom = mockAtom(5, 5);
    drawingEntitiesManager.addRGroup(1, new RGroup(), [deletedAtom]);
    drawingEntitiesManager.addRGroup(2, new RGroup(), [unrelatedAtom]);
    drawingEntitiesManager.addRGroupAttachmentPoint(unrelatedAtom, 'primary');

    const command = drawingEntitiesManager.deleteDrawingEntity(
      deletedAtom,
      false,
    );
    command.execute(mockRenderersManager());

    const [, otherRGroup] = [...drawingEntitiesManager.rgroups.values()];
    expect(otherRGroup.memberAtoms).toEqual([unrelatedAtom]);
    expect(drawingEntitiesManager.rgroupAttachmentPoints.size).toBe(1);
  });
});
