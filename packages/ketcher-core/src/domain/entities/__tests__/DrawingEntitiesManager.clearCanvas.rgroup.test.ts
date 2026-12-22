import { type Mock } from 'vitest';
import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import type { EditorPort } from '../EditorPort';
import { Vec2 } from '../vec2';
import { Atom } from '../CoreAtom';
import type { BaseMonomer } from '../BaseMonomer';
import { AtomLabel } from 'domain/constants';
import { provideEditorInstance } from 'application/editor/editorSingleton';

// clearCanvas()/deleteAllEntities() read provideEditorInstance().renderersContainer
// only to tell it to remove each entity's renderer; neither needs a live canvas
// (same constraint AtomRenderer.test.ts notes for its own provideEditorInstance
// usage).
vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

function mockAtom(x: number, y: number): Atom {
  return new Atom(new Vec2(x, y), {} as BaseMonomer, 0, AtomLabel.C);
}

function mockRenderersContainer() {
  return {
    deleteMonomer: vi.fn(),
    deletePolymerBond: vi.fn(),
    deleteMonomerToAtomBond: vi.fn(),
    deleteAtom: vi.fn(),
    deleteBond: vi.fn(),
    deleteRxnArrow: vi.fn(),
    deleteMultitailArrow: vi.fn(),
    deleteRxnPlus: vi.fn(),
    deleteStereoFlag: vi.fn(),
    deleteSGroup: vi.fn(),
    deleteRGroup: vi.fn(),
    deleteRGroupAttachmentPoint: vi.fn(),
  };
}

/**
 * Regression test for a real bug reported after shipping R-group
 * visualization: switching macro -> micro -> macro left dead R-group
 * bracket/attachment-point overlays on the canvas, because clearCanvas()
 * (called on every macro -> micro switch, right before the macro
 * DrawingEntitiesManager is discarded) removed every other entity's
 * renderer but never `this.rgroups` / `this.rgroupAttachmentPoints` - so
 * their D3 elements never left the shared canvas and a later macro struct
 * conversion added new ones on top of them. deleteAllEntities() (the
 * "Clear canvas" button) had the identical gap.
 */
describe('DrawingEntitiesManager.clearCanvas removes R-group renderers', () => {
  it('tells the renderers container to delete every R-group definition and attachment point', () => {
    const renderersContainer = mockRenderersContainer();
    (provideEditorInstance as Mock).mockReturnValue({ renderersContainer });

    // clearCanvas reads the renderers container through the manager's editor port.
    const drawingEntitiesManager = new DrawingEntitiesManager({
      editor: {
        renderersContainer,
        sequenceRenderer: { clear: vi.fn() },
      } as unknown as EditorPort,
    });
    drawingEntitiesManager.addRGroup(1, {}, [mockAtom(0, 0)]);
    drawingEntitiesManager.addRGroupAttachmentPoint(mockAtom(1, 1), 'primary');

    const [rgroupDrawingEntity] = [...drawingEntitiesManager.rgroups.values()];
    const [rgroupAttachmentPointDrawingEntity] = [
      ...drawingEntitiesManager.rgroupAttachmentPoints.values(),
    ];

    drawingEntitiesManager.clearCanvas();

    expect(renderersContainer.deleteRGroup).toHaveBeenCalledWith(
      rgroupDrawingEntity,
    );
    expect(renderersContainer.deleteRGroupAttachmentPoint).toHaveBeenCalledWith(
      rgroupAttachmentPointDrawingEntity,
    );
  });
});

describe('DrawingEntitiesManager.deleteAllEntities removes R-group renderers', () => {
  it('merges an undoable delete operation for every R-group definition and attachment point', () => {
    const renderersContainer = mockRenderersContainer();
    (provideEditorInstance as Mock).mockReturnValue({ renderersContainer });

    const drawingEntitiesManager = new DrawingEntitiesManager();
    drawingEntitiesManager.addRGroup(1, {}, [mockAtom(0, 0)]);
    drawingEntitiesManager.addRGroupAttachmentPoint(mockAtom(1, 1), 'primary');

    expect(drawingEntitiesManager.rgroups.size).toBe(1);
    expect(drawingEntitiesManager.rgroupAttachmentPoints.size).toBe(1);

    // deleteAllEntities() only builds the Command; like every other entity's
    // delete operation, the model mutation happens when execute() runs (the
    // real caller runs it via Command.execute(renderersManager)).
    const command = drawingEntitiesManager.deleteAllEntities();
    command.operations.forEach((operation) =>
      operation.execute(renderersContainer as never),
    );

    expect(drawingEntitiesManager.rgroups.size).toBe(0);
    expect(drawingEntitiesManager.rgroupAttachmentPoints.size).toBe(0);
    expect(renderersContainer.deleteRGroup).toHaveBeenCalled();
    expect(renderersContainer.deleteRGroupAttachmentPoint).toHaveBeenCalled();
  });
});
