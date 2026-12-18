import {
  Atom,
  Bond,
  SGroup,
  SGroupAttachmentPoint,
  Struct,
  Vec2,
} from 'domain/entities';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';
import { Peptide } from 'domain/entities/Peptide';
import { peptideMonomerItem } from '../mock-data';

// Builders shared by the tests of monomer S-groups and their stereo bonds

export const createMonomerSGroup = (struct: Struct, atomId: number) => {
  const monomer = new Peptide(peptideMonomerItem);
  monomer.monomerItem.expanded = true;
  const sgroup = new MonomerMicromolecule(SGroup.TYPES.SUP, monomer);
  const sgroupId = struct.sgroups.add(sgroup);
  sgroup.id = sgroupId;
  sgroup.data.expanded = true;
  const atom = struct.atoms.get(atomId);
  sgroup.pp = atom ? new Vec2(atom.pp) : new Vec2();
  struct.atomAddToSGroup(sgroupId, atomId);
  return sgroupId;
};

export const addAttachmentPoint = (
  struct: Struct,
  sgroupId: number,
  atomId: number,
  attachmentPointNumber: number,
  leaveAtomId?: number,
) => {
  struct.sgroups
    .get(sgroupId)
    ?.addAttachmentPoint(
      new SGroupAttachmentPoint(
        atomId,
        leaveAtomId,
        undefined,
        attachmentPointNumber,
      ),
    );
};

/**
 * A chiral phosphate between two monomers: both of its attachment points sit
 * on the phosphorus, and each bond carries the number of the attachment point
 * it uses (#11485).
 */
export const createChiralPhosphateBetweenMonomers = () => {
  const struct = new Struct();
  const phosphorusId = struct.atoms.add(
    new Atom({ label: 'P', pp: new Vec2(0, 0) }),
  );
  const leftNeighborId = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(-1, 0) }),
  );
  const rightNeighborId = struct.atoms.add(
    new Atom({ label: 'N', pp: new Vec2(1, 0) }),
  );
  const firstBondId = struct.bonds.add(
    new Bond({
      begin: leftNeighborId,
      end: phosphorusId,
      type: Bond.PATTERN.TYPE.SINGLE,
      beginSuperatomAttachmentPointNumber: 1,
      endSuperatomAttachmentPointNumber: 1,
    }),
  );
  const secondBondId = struct.bonds.add(
    new Bond({
      begin: rightNeighborId,
      end: phosphorusId,
      type: Bond.PATTERN.TYPE.SINGLE,
      beginSuperatomAttachmentPointNumber: 1,
      endSuperatomAttachmentPointNumber: 2,
    }),
  );
  struct.bondInitHalfBonds(firstBondId);
  struct.bondInitHalfBonds(secondBondId);
  struct.initNeighbors();

  const phosphateSGroupId = createMonomerSGroup(struct, phosphorusId);
  const leftMonomerSGroupId = createMonomerSGroup(struct, leftNeighborId);
  const rightMonomerSGroupId = createMonomerSGroup(struct, rightNeighborId);
  addAttachmentPoint(struct, phosphateSGroupId, phosphorusId, 1, 1);
  addAttachmentPoint(struct, phosphateSGroupId, phosphorusId, 2, 2);
  addAttachmentPoint(struct, leftMonomerSGroupId, leftNeighborId, 1);
  addAttachmentPoint(struct, rightMonomerSGroupId, rightNeighborId, 1);

  // Bonds are flipped so that their narrow end sits at the phosphorus, which
  // gives them new ids, so they are looked up by their atoms
  const getBondToPhosphorus = (neighborId: number) => {
    const bondId = struct.findBondId(phosphorusId, neighborId);
    return bondId === null ? undefined : struct.bonds.get(bondId);
  };

  return {
    struct,
    phosphorusId,
    leftNeighborId,
    rightNeighborId,
    phosphateSGroupId,
    getBondToPhosphorus,
  };
};
