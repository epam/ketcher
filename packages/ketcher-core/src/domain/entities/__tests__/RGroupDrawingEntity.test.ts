import { RGroupDrawingEntity } from '../RGroupDrawingEntity';
import { RGroup } from '../rgroup';
import { Vec2 } from '../vec2';
import type { Atom } from '../CoreAtom';

function mockAtom(x: number, y: number): Atom {
  return { position: new Vec2(x, y) } as Atom;
}

describe('RGroupDrawingEntity', () => {
  it('stores the rgroup number, the wrapped RGroup, and its member atoms', () => {
    const rgroup = new RGroup({ resth: true, range: '>0', ifthen: 0 });
    const memberAtoms = [mockAtom(0, 0), mockAtom(2, 0)];

    const entity = new RGroupDrawingEntity(1, rgroup, memberAtoms);

    expect(entity.rgroupNumber).toBe(1);
    expect(entity.rgroup).toBe(rgroup);
    expect(entity.memberAtoms).toBe(memberAtoms);
  });

  it('computes its center as the average position of its member atoms', () => {
    const rgroup = new RGroup();
    const entity = new RGroupDrawingEntity(1, rgroup, [
      mockAtom(0, 0),
      mockAtom(4, 2),
    ]);

    expect(entity.center.x).toBe(2);
    expect(entity.center.y).toBe(1);
  });

  it('defaults to the origin when there are no member atoms', () => {
    const rgroup = new RGroup();
    const entity = new RGroupDrawingEntity(1, rgroup, []);

    expect(entity.center.x).toBe(0);
    expect(entity.center.y).toBe(0);
  });
});
