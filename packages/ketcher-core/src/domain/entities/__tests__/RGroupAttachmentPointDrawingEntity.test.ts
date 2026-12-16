import { RGroupAttachmentPointDrawingEntity } from '../RGroupAttachmentPointDrawingEntity';
import { Vec2 } from '../vec2';
import type { Atom } from '../CoreAtom';

function mockAtom(x: number, y: number): Atom {
  return { position: new Vec2(x, y) } as Atom;
}

describe('RGroupAttachmentPointDrawingEntity', () => {
  it('stores the attached atom and its type', () => {
    const atom = mockAtom(1, 2);
    const entity = new RGroupAttachmentPointDrawingEntity(atom, 'primary');

    expect(entity.atom).toBe(atom);
    expect(entity.type).toBe('primary');
  });

  it("derives its center from the attached atom's current position", () => {
    const atom = mockAtom(1, 2);
    const entity = new RGroupAttachmentPointDrawingEntity(atom, 'secondary');

    expect(entity.center).toEqual(new Vec2(1, 2));

    atom.position.x = 10;
    expect(entity.center.x).toBe(10);
  });
});
