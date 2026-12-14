import { Atom, SGroup, Struct, Vec2 } from 'domain/entities';
import { Peptide } from 'domain/entities/Peptide';
import { SGroupDrawingEntity } from 'domain/entities/SGroupDrawingEntity';
import { peptideMonomerItem } from '../../mock-data';

describe('SGroupDrawingEntity label positions', () => {
  it('uses the atom center until the renderer provides a label position', () => {
    const struct = new Struct();
    const group = new SGroup(SGroup.TYPES.DAT);
    group.atoms = [
      struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(2, 4) })),
      struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(6, 8) })),
    ];
    const monomer = new Peptide({ ...peptideMonomerItem, struct });
    const entity = new SGroupDrawingEntity(group, monomer, 0);

    expect(entity.position).toEqual(new Vec2(4, 6));
    entity.moveRelative(new Vec2(1, 2));
    expect(group.pp).toBeNull();
    expect(entity.position).toEqual(new Vec2(4, 6));
    group.pp = new Vec2(20, 30);
    expect(entity.position).toBe(group.pp);
  });
});
