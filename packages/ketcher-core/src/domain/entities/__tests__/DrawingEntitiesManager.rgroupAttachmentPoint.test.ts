import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import { RGroupAttachmentPointAddOperation } from 'domain/operations/coreRGroup/rgroupAttachmentPoint';
import { Vec2 } from '../vec2';
import { Atom } from '../CoreAtom';
import type { BaseMonomer } from '../BaseMonomer';
import { AtomLabel } from 'domain/constants';
import type { RenderersManager } from 'application/render/renderers/RenderersManager';

function mockAtom(x: number, y: number): Atom {
  return new Atom(new Vec2(x, y), {} as BaseMonomer, 0, AtomLabel.C);
}

// Stands in for RenderersManager so the add/invert cycle can be tested
// without a real D3/DOM canvas - only the methods `Command.execute`/
// `Command.invert` and the R-group attachment point operations actually
// call are needed.
function mockRenderersManager(): RenderersManager {
  return {
    addRGroupAttachmentPoint: () => {},
    deleteRGroupAttachmentPoint: () => {},
    reinitializeViewModel: () => {},
    runPostRenderMethods: () => {},
  } as unknown as RenderersManager;
}

describe('DrawingEntitiesManager.addRGroupAttachmentPoint', () => {
  it('adds a single undoable operation that registers the R-group attachment point entity', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const atom = mockAtom(0, 0);

    const command = drawingEntitiesManager.addRGroupAttachmentPoint(
      atom,
      'primary',
    );

    expect(command.operations).toHaveLength(1);
    expect(drawingEntitiesManager.rgroupAttachmentPoints.size).toBe(1);

    const [entity] = [
      ...drawingEntitiesManager.rgroupAttachmentPoints.values(),
    ];
    expect(entity.atom).toBe(atom);
    expect(entity.type).toBe('primary');
  });

  it('removes the entity again when the add operation is inverted (undo)', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const atom = mockAtom(0, 0);

    const command = drawingEntitiesManager.addRGroupAttachmentPoint(
      atom,
      'secondary',
    );
    expect(drawingEntitiesManager.rgroupAttachmentPoints.size).toBe(1);

    const operation = command
      .operations[0] as RGroupAttachmentPointAddOperation;
    operation.invert(mockRenderersManager());

    expect(drawingEntitiesManager.rgroupAttachmentPoints.size).toBe(0);
  });
});

// `AtomRenderer` reads this back-reference directly off the atom instead of
// asking the editor to search the model for it - DrawingEntitiesManager is
// still the one place that sets/clears it, the same way it owns `addBond`/
// `deleteBond` on `Atom.bonds`.
describe('DrawingEntitiesManager keeps Atom.rgroupAttachmentPoint in sync', () => {
  it('sets the back-reference on the atom when an attachment point is added', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const atom = mockAtom(0, 0);
    drawingEntitiesManager.addRGroupAttachmentPoint(atom, 'primary');

    const [entity] = [
      ...drawingEntitiesManager.rgroupAttachmentPoints.values(),
    ];
    expect(atom.rgroupAttachmentPoint).toBe(entity);
  });

  it('leaves an unrelated atom without a back-reference', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const atom = mockAtom(0, 0);
    const otherAtom = mockAtom(1, 1);
    drawingEntitiesManager.addRGroupAttachmentPoint(atom, 'primary');

    expect(otherAtom.rgroupAttachmentPoint).toBeUndefined();
  });

  it('clears the back-reference when the attachment point is deleted', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const atom = mockAtom(0, 0);
    drawingEntitiesManager.addRGroupAttachmentPoint(atom, 'primary');
    const [entity] = [
      ...drawingEntitiesManager.rgroupAttachmentPoints.values(),
    ];

    const command = drawingEntitiesManager.deleteRGroupAttachmentPoint(entity);
    command.execute(mockRenderersManager());

    expect(atom.rgroupAttachmentPoint).toBeUndefined();
  });

  it('restores the back-reference when the delete is inverted (undo)', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const atom = mockAtom(0, 0);
    drawingEntitiesManager.addRGroupAttachmentPoint(atom, 'primary');
    const [entity] = [
      ...drawingEntitiesManager.rgroupAttachmentPoints.values(),
    ];

    const command = drawingEntitiesManager.deleteRGroupAttachmentPoint(entity);
    command.execute(mockRenderersManager());
    command.invert(mockRenderersManager());

    expect(atom.rgroupAttachmentPoint).toBe(entity);
  });
});

describe('DrawingEntitiesManager.isRGroupAttachmentPointNumberingRequired', () => {
  it('is false when no secondary attachment point exists on the canvas', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    drawingEntitiesManager.addRGroupAttachmentPoint(mockAtom(0, 0), 'primary');
    drawingEntitiesManager.addRGroupAttachmentPoint(mockAtom(1, 1), 'primary');

    expect(
      drawingEntitiesManager.isRGroupAttachmentPointNumberingRequired(),
    ).toBe(false);
  });

  it('is true once a secondary attachment point exists anywhere on the canvas', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    drawingEntitiesManager.addRGroupAttachmentPoint(mockAtom(0, 0), 'primary');
    drawingEntitiesManager.addRGroupAttachmentPoint(
      mockAtom(1, 1),
      'secondary',
    );

    expect(
      drawingEntitiesManager.isRGroupAttachmentPointNumberingRequired(),
    ).toBe(true);
  });
});
