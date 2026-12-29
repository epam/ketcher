import {
  Atom,
  Bond,
  MonomerMicromolecule,
  SGroup,
  SGroupAttachmentPoint,
  Struct,
  Vec2,
} from 'domain/entities';
import { Peptide } from 'domain/entities/Peptide';
import { peptideMonomerItem } from '../mock-data';

export const createExpandedMonomerSGroupFixture = ({
  leavingAtomPosition,
  connectToNeighbor = false,
}: {
  leavingAtomPosition: Vec2;
  connectToNeighbor?: boolean;
}) => {
  const struct = new Struct();
  const visibleAtomId = struct.atoms.add(
    new Atom({ label: 'N', pp: new Vec2(10, 0), fragment: 0 }),
  );
  const leavingAtomId = struct.atoms.add(
    new Atom({ label: 'H', pp: leavingAtomPosition, fragment: 0 }),
  );

  const monomer = new Peptide({ ...peptideMonomerItem, struct });
  const sGroup = new MonomerMicromolecule(SGroup.TYPES.SUP, monomer);
  sGroup.data.expanded = true;
  sGroup.data.name = 'A';
  sGroup.atoms = [visibleAtomId, leavingAtomId];
  sGroup.addAttachmentPoints(
    [new SGroupAttachmentPoint(visibleAtomId, leavingAtomId, 'R1', 1)],
    false,
  );
  const sGroupId = struct.sgroups.add(sGroup);
  sGroup.id = sGroupId;
  struct.atoms.get(visibleAtomId)?.sgs.add(sGroupId);
  struct.atoms.get(leavingAtomId)?.sgs.add(sGroupId);

  if (connectToNeighbor) {
    const neighborAtomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(5, 0), fragment: 1 }),
    );
    struct.bonds.add(
      new Bond({
        type: Bond.PATTERN.TYPE.SINGLE,
        begin: visibleAtomId,
        end: neighborAtomId,
        beginSuperatomAttachmentPointNumber: 1,
      }),
    );
  }

  return { struct, monomer, sGroup, visibleAtomId, leavingAtomId };
};
