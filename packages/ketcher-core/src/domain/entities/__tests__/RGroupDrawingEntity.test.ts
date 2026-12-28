import { RGroupDrawingEntity } from '../RGroupDrawingEntity';
import { Vec2 } from '../vec2';
import type { Atom } from '../CoreAtom';

function mockAtom(x: number, y: number): Atom {
  return { position: new Vec2(x, y) } as Atom;
}

describe('RGroupDrawingEntity', () => {
  it('stores the rgroup number, copies the occurrence/RestH/logic attributes, and keeps its member atoms', () => {
    const memberAtoms = [mockAtom(0, 0), mockAtom(2, 0)];

    const entity = new RGroupDrawingEntity(
      1,
      { resth: true, range: '>0', ifthen: 0 },
      memberAtoms,
    );

    expect(entity.rgroupNumber).toBe(1);
    expect(entity.hasRestHydrogen).toBe(true);
    expect(entity.range).toBe('>0');
    expect(entity.ifthen).toBe(0);
    expect(entity.memberAtoms).toBe(memberAtoms);
  });

  it('defaults occurrence/RestH/logic attributes when none are given', () => {
    const entity = new RGroupDrawingEntity(1, {}, []);

    expect(entity.hasRestHydrogen).toBe(false);
    expect(entity.range).toBe('');
    expect(entity.ifthen).toBe(0);
  });

  it('getAttributes returns the current occurrence/RestH/logic fields', () => {
    const entity = new RGroupDrawingEntity(
      1,
      { resth: true, range: '1,2', ifthen: 3 },
      [],
    );

    expect(entity.getAttributes()).toEqual({
      resth: true,
      range: '1,2',
      ifthen: 3,
    });
  });

  it('computes its center as the average position of its member atoms', () => {
    const entity = new RGroupDrawingEntity(1, {}, [
      mockAtom(0, 0),
      mockAtom(4, 2),
    ]);

    expect(entity.center.x).toBe(2);
    expect(entity.center.y).toBe(1);
  });

  it('defaults to the origin when there are no member atoms', () => {
    const entity = new RGroupDrawingEntity(1, {}, []);

    expect(entity.center.x).toBe(0);
    expect(entity.center.y).toBe(0);
  });
});
