import { fromTwoMethylsAddition } from 'application/editor/actions';
import { Render, ReStruct } from 'application/render';
import type { RenderOptions } from 'application/render/render.types';
import { Atom, Bond, Struct, Vec2 } from 'domain/entities';

function createTwoCarbons(): ReStruct {
  const struct = new Struct();
  const [begin, end] = [0, 1].map((x) =>
    struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(x, 0) })),
  );
  struct.bonds.add(new Bond({ begin, end, type: Bond.PATTERN.TYPE.SINGLE }));
  struct.initHalfBonds();
  struct.initNeighbors();
  struct.markFragments();
  const options = { scale: 40, width: 100, height: 100 };
  const render = new Render(
    document as unknown as HTMLElement,
    options as unknown as RenderOptions,
  );
  return new ReStruct(struct, render);
}

describe('fromTwoMethylsAddition', () => {
  it('leaves equal angles at the end of a chain', () => {
    const restruct = createTwoCarbons();
    fromTwoMethylsAddition(restruct, 1);
    const { atoms, bonds } = restruct.molecule;
    expect([atoms.size, bonds.size]).toEqual([4, 3]);
    const center = atoms.get(1)?.pp as Vec2;
    const [a, b, c] = [0, 2, 3].map((id) =>
      Vec2.diff(atoms.get(id)?.pp as Vec2, center),
    );
    [Vec2.dot(a, b), Vec2.dot(b, c), Vec2.dot(c, a)].forEach((dot) =>
      expect(dot).toBeCloseTo(-0.5, 6),
    );
  });
});
