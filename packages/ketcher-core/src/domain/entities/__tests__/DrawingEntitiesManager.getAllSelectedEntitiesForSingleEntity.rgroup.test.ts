import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import { RGroupDrawingEntity } from '../RGroupDrawingEntity';
import { RGroupAttachmentPointDrawingEntity } from '../RGroupAttachmentPointDrawingEntity';
import { RGroup } from '../rgroup';
import { Vec2 } from '../vec2';
import type { Atom } from '../CoreAtom';

function mockAtom(x: number, y: number): Atom {
  const atom: { position: Vec2; selected: boolean; turnOnSelection(): void } = {
    position: new Vec2(x, y),
    selected: false,
    turnOnSelection: () => {
      atom.selected = true;
    },
  };
  return atom as unknown as Atom;
}

describe('DrawingEntitiesManager.getAllSelectedEntitiesForSingleEntity (R-group overlays)', () => {
  it('clicking an R-group definition bracket selects its member atoms, not the definition itself', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const firstAtom = mockAtom(0, 0);
    const secondAtom = mockAtom(2, 0);
    const rgroupDrawingEntity = new RGroupDrawingEntity(1, new RGroup(), [
      firstAtom,
      secondAtom,
    ]);

    const { command, drawingEntities } =
      drawingEntitiesManager.getAllSelectedEntitiesForSingleEntity(
        rgroupDrawingEntity,
      );

    expect(drawingEntities).toEqual([firstAtom, secondAtom]);
    expect(firstAtom.selected).toBe(true);
    expect(secondAtom.selected).toBe(true);
    expect(command.operations).toHaveLength(2);
  });

  it('skips a member atom that is already selected (e.g. part of a prior selection in the same gesture)', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const firstAtom = mockAtom(0, 0);
    const secondAtom = mockAtom(2, 0);
    const rgroupDrawingEntity = new RGroupDrawingEntity(1, new RGroup(), [
      firstAtom,
      secondAtom,
    ]);

    const { drawingEntities } =
      drawingEntitiesManager.getAllSelectedEntitiesForSingleEntity(
        rgroupDrawingEntity,
        true,
        [firstAtom],
      );

    expect(drawingEntities).toEqual([secondAtom]);
  });

  it('clicking an R-group attachment-point marker selects its single attached atom', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const atom = mockAtom(0, 0);
    const rgroupAttachmentPointDrawingEntity =
      new RGroupAttachmentPointDrawingEntity(atom, 'primary');

    const { command, drawingEntities } =
      drawingEntitiesManager.getAllSelectedEntitiesForSingleEntity(
        rgroupAttachmentPointDrawingEntity,
      );

    expect(drawingEntities).toEqual([atom]);
    expect(atom.selected).toBe(true);
    expect(command.operations).toHaveLength(1);
  });
});
