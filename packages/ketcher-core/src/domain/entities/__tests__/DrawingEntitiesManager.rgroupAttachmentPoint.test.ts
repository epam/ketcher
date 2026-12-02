import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import { RGroupAttachmentPointAddOperation } from 'domain/operations/coreRGroup/rgroupAttachmentPoint';
import { Vec2 } from '../vec2';
import type { Atom } from '../CoreAtom';
import type { RenderersManager } from 'application/render/renderers/RenderersManager';

function mockAtom(x: number, y: number): Atom {
  return { position: new Vec2(x, y) } as Atom;
}

// Stands in for RenderersManager so the add/invert cycle can be tested
// without a real D3/DOM canvas - only the two methods
// RGroupAttachmentPointAddOperation actually calls are needed.
function mockRenderersManager(): RenderersManager {
  return {
    addRGroupAttachmentPoint: () => {},
    deleteRGroupAttachmentPoint: () => {},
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
