import { getStructureBbox } from 'domain/entities/structureBbox';
import { Vec2 } from 'domain/entities';
import { Peptide } from 'domain/entities/Peptide';
import { peptideMonomerItem } from '../../mock-data';

describe('selection structure bounds', () => {
  it('returns zero bounds for an empty selection', () => {
    expect(getStructureBbox([])).toEqual({
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      width: 0,
      height: 0,
    });
  });

  it.each([
    {
      points: [
        [0, 0],
        [4, 6],
      ],
      expected: [0, 4, 0, 6],
    },
    {
      points: [
        [2, 3],
        [4, 6],
      ],
      expected: [2, 4, 3, 6],
    },
  ])(
    'includes zero coordinates without introducing the origin ($points)',
    ({ points, expected }) => {
      const entities = points.map(([x, y]) => {
        const monomer = new Peptide(peptideMonomerItem);
        monomer.moveRelative(new Vec2(x, y).sub(monomer.position));
        return monomer;
      });
      const [left, right, top, bottom] = expected;
      expect(getStructureBbox(entities)).toEqual({
        left,
        right,
        top,
        bottom,
        width: right - left,
        height: bottom - top,
      });
    },
  );
});
