/****************************************************************************
 * Copyright 2025 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import { type Mock, vi } from 'vitest';
import {
  fromSgroupAddition,
  fromSgroupDeletion,
  setExpandMonomerSGroup,
} from 'application/editor/actions/sgroup';
import { Render } from 'application/render';
import type { RenderOptions } from 'application/render/render.types';
import { ReStruct } from 'application/render/restruct';
import {
  Atom,
  Bond,
  SGroup,
  SGroupAttachmentPoint,
  Struct,
  Vec2,
} from 'domain/entities';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';
import { prepareStructForKet } from 'domain/serializers/ket/toKet/prepare';
import { Peptide } from 'domain/entities/Peptide';
import { getAttachmentPointStereoBond } from 'domain/helpers/getAttachmentPointStereoBond';
import { peptideMonomerItem } from '../../../mock-data';
import { SGroupCreate } from 'application/editor/operations/sgroup';

import {
  addAttachmentPoint,
  createChiralPhosphateBetweenMonomers,
  createMonomerSGroup,
} from '../../../helpers/chiralPhosphate';

vi.mock('domain/helpers/getAttachmentPointStereoBond', () => ({
  getAttachmentPointStereoBond: vi.fn(),
}));

const createRestruct = (struct: Struct) => {
  const options = {
    scale: 40,
    width: 100,
    height: 100,
  } as unknown as RenderOptions;
  const render = new Render(document as unknown as HTMLElement, options);
  return new ReStruct(struct, render);
};

/**
 * Builds a plain zig-zag carbon chain of unit bond length, the micromolecules
 * equivalent of drawing `CCCCCCCC` on the canvas.
 */
const createZigZagChain = (struct: Struct, atomsCount: number) => {
  const atomIds: number[] = [];
  for (let index = 0; index < atomsCount; index++) {
    atomIds.push(
      struct.atoms.add(
        new Atom({
          label: 'C',
          pp: new Vec2(
            index * Math.cos(Math.PI / 6),
            index % 2 === 0 ? 0 : -0.5,
          ),
        }),
      ),
    );
  }

  for (let index = 0; index < atomsCount - 1; index++) {
    const bond = new Bond({
      begin: atomIds[index],
      end: atomIds[index + 1],
      type: Bond.PATTERN.TYPE.SINGLE,
    });
    const bondId = struct.bonds.add(bond);
    struct.bondInitHalfBonds(bondId, bond);
  }

  return atomIds;
};

describe('setExpandMonomerSGroup', () => {
  afterEach(() => {
    (getAttachmentPointStereoBond as Mock).mockReset();
  });

  it('preserves explicit false expanded state when creating monomer S-groups', () => {
    const struct = new Struct();
    const monomer = new Peptide(peptideMonomerItem);
    monomer.monomerItem.expanded = true;
    const options = {
      scale: 40,
      width: 100,
      height: 100,
    } as unknown as RenderOptions;
    const render = new Render(document as unknown as HTMLElement, options);
    const restruct = new ReStruct(struct, render);
    const createSGroup = new SGroupCreate(
      0,
      SGroup.TYPES.SUP,
      new Vec2(0, 0),
      false,
      'A',
      undefined,
      monomer,
    );

    createSGroup.execute(restruct);

    expect(struct.sgroups.get(0)?.data.expanded).toBe(false);
    expect(monomer.monomerItem.expanded).toBe(false);
  });

  it('preserves stereo bonds when collapsing monomers', () => {
    const struct = new Struct();
    const atom1Id = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0) }),
    );
    const atom2Id = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(1, 0) }),
    );
    const bond = new Bond({
      begin: atom1Id,
      end: atom2Id,
      type: Bond.PATTERN.TYPE.SINGLE,
      stereo: Bond.PATTERN.STEREO.UP,
    });
    const bondId = struct.bonds.add(bond);
    struct.bondInitHalfBonds(bondId, bond);
    struct.initNeighbors();

    const firstMonomerSGroupId = createMonomerSGroup(struct, atom1Id);
    createMonomerSGroup(struct, atom2Id);

    const options = {
      scale: 40,
      width: 100,
      height: 100,
    } as unknown as RenderOptions;
    const render = new Render(document as unknown as HTMLElement, options);
    const restruct = new ReStruct(struct, render);

    setExpandMonomerSGroup(restruct, firstMonomerSGroupId, { expanded: false });

    expect(struct.bonds.get(bondId)?.stereo).toBe(Bond.PATTERN.STEREO.UP);
  });

  it('keeps stereo from expanded monomer when collapsing another', () => {
    const struct = new Struct();
    const atom1Id = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0) }),
    );
    const atom2Id = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(1, 0) }),
    );
    const bond = new Bond({
      begin: atom2Id,
      end: atom1Id,
      type: Bond.PATTERN.TYPE.SINGLE,
      stereo: Bond.PATTERN.STEREO.NONE,
    });
    const bondId = struct.bonds.add(bond);
    struct.bondInitHalfBonds(bondId, bond);
    struct.initNeighbors();

    const firstMonomerSGroupId = createMonomerSGroup(struct, atom1Id);
    const secondMonomerSGroupId = createMonomerSGroup(struct, atom2Id);
    addAttachmentPoint(struct, firstMonomerSGroupId, atom1Id, 1);
    addAttachmentPoint(struct, secondMonomerSGroupId, atom2Id, 1);

    const firstMonomerSGroup = struct.sgroups.get(firstMonomerSGroupId);
    const secondMonomerSGroup = struct.sgroups.get(secondMonomerSGroupId);
    const stereoBondMock = getAttachmentPointStereoBond as Mock;
    stereoBondMock.mockImplementation((sgroup) => {
      if (sgroup === firstMonomerSGroup) {
        return Bond.PATTERN.STEREO.UP;
      }
      if (sgroup === secondMonomerSGroup) {
        return Bond.PATTERN.STEREO.DOWN;
      }
      return null;
    });

    const options = {
      scale: 40,
      width: 100,
      height: 100,
    } as unknown as RenderOptions;
    const render = new Render(document as unknown as HTMLElement, options);
    const restruct = new ReStruct(struct, render);

    setExpandMonomerSGroup(restruct, firstMonomerSGroupId, { expanded: false });

    expect(struct.bonds.get(bondId)?.stereo).toBe(Bond.PATTERN.STEREO.DOWN);
  });

  it('draws the opposite stereo bond on the second attachment point when expanding a chiral phosphate', () => {
    const {
      struct,
      phosphorusId,
      phosphateSGroupId,
      leftNeighborId,
      rightNeighborId,
      getBondToPhosphorus,
    } = createChiralPhosphateBetweenMonomers();

    const phosphateSGroup = struct.sgroups.get(phosphateSGroupId);
    const stereoBondMock = getAttachmentPointStereoBond as Mock;
    stereoBondMock.mockImplementation((sgroup, attachmentPoint) =>
      sgroup === phosphateSGroup && attachmentPoint.attachmentPointNumber === 1
        ? Bond.PATTERN.STEREO.UP
        : null,
    );
    if (phosphateSGroup instanceof MonomerMicromolecule) {
      phosphateSGroup.data.expanded = false;
      phosphateSGroup.setExpanded(false);
    }

    const options = {
      scale: 40,
      width: 100,
      height: 100,
    } as unknown as RenderOptions;
    const render = new Render(document as unknown as HTMLElement, options);
    const restruct = new ReStruct(struct, render);

    setExpandMonomerSGroup(restruct, phosphateSGroupId, { expanded: true });

    const firstAttachmentPointBond = getBondToPhosphorus(leftNeighborId);
    const secondAttachmentPointBond = getBondToPhosphorus(rightNeighborId);

    expect(firstAttachmentPointBond?.stereo).toBe(Bond.PATTERN.STEREO.UP);
    expect(firstAttachmentPointBond?.begin).toBe(phosphorusId);
    expect(secondAttachmentPointBond?.stereo).toBe(Bond.PATTERN.STEREO.DOWN);
    expect(secondAttachmentPointBond?.begin).toBe(phosphorusId);
  });

  describe('repositioning of the neighbour structures', () => {
    /*
     * Reproduces creating a monomer out of the middle of a plain chain: the
     * monomer covers atoms 2..4 plus a branch that makes it taller than the
     * chain, so its label is not centred between its attachment points.
     */
    const createChainWithMonomerInTheMiddle = () => {
      const struct = new Struct();
      const atomIds = createZigZagChain(struct, 8);
      const branchAtomId = struct.atoms.add(
        new Atom({ label: 'O', pp: new Vec2(2 * Math.cos(Math.PI / 6), -1.5) }),
      );
      const branchBond = new Bond({
        begin: atomIds[3],
        end: branchAtomId,
        type: Bond.PATTERN.TYPE.SINGLE,
      });
      const branchBondId = struct.bonds.add(branchBond);
      struct.bondInitHalfBonds(branchBondId, branchBond);
      struct.initNeighbors();

      const monomer = new Peptide(peptideMonomerItem);
      monomer.monomerItem.expanded = true;
      const sgroup = new MonomerMicromolecule(SGroup.TYPES.SUP, monomer);
      const sgroupId = struct.sgroups.add(sgroup);
      sgroup.id = sgroupId;
      sgroup.data.expanded = true;
      [atomIds[2], atomIds[3], atomIds[4], branchAtomId].forEach((atomId) =>
        struct.atomAddToSGroup(sgroupId, atomId),
      );
      sgroup.pp = new Vec2(2 * Math.cos(Math.PI / 6), -0.5);
      addAttachmentPoint(struct, sgroupId, atomIds[2], 1);
      addAttachmentPoint(struct, sgroupId, atomIds[4], 2);

      return {
        struct,
        sgroup,
        sgroupId,
        // The two atoms outside the monomer that its bonds to outside reach.
        leftNeighbourId: atomIds[1],
        rightNeighbourId: atomIds[5],
        leftAttachmentId: atomIds[2],
        rightAttachmentId: atomIds[4],
        atomIds,
      };
    };

    it('keeps bonds to outside at their original length and angle when collapsing', () => {
      const {
        struct,
        sgroup,
        sgroupId,
        leftNeighbourId,
        rightNeighbourId,
        leftAttachmentId,
        rightAttachmentId,
      } = createChainWithMonomerInTheMiddle();
      const pairs = [
        [leftNeighbourId, leftAttachmentId],
        [rightNeighbourId, rightAttachmentId],
      ];
      // Bond vectors while expanded, measured from the attachment atom.
      const expandedBondVectors = pairs.map(([neighbourId, attachmentId]) =>
        Vec2.diff(
          struct.atoms.get(neighbourId)!.pp,
          struct.atoms.get(attachmentId)!.pp,
        ),
      );

      setExpandMonomerSGroup(createRestruct(struct), sgroupId, {
        expanded: false,
      });

      // Collapsed, the same bonds end on the label, so they are measured from it.
      pairs.forEach(([neighbourId], index) => {
        const collapsedBondVector = Vec2.diff(
          struct.atoms.get(neighbourId)!.pp,
          sgroup.getContractedPosition(struct).position,
        );

        expect(collapsedBondVector.x).toBeCloseTo(expandedBondVectors[index].x);
        expect(collapsedBondVector.y).toBeCloseTo(expandedBondVectors[index].y);
      });
    });

    it('restores the original positions when expanding back', () => {
      const { struct, sgroupId, atomIds } = createChainWithMonomerInTheMiddle();
      const positionsBefore = atomIds.map(
        (atomId) => new Vec2(struct.atoms.get(atomId)!.pp),
      );

      setExpandMonomerSGroup(createRestruct(struct), sgroupId, {
        expanded: false,
      });
      setExpandMonomerSGroup(createRestruct(struct), sgroupId, {
        expanded: true,
      });

      atomIds.forEach((atomId, index) => {
        expect(struct.atoms.get(atomId)!.pp.x).toBeCloseTo(
          positionsBefore[index].x,
        );
        expect(struct.atoms.get(atomId)!.pp.y).toBeCloseTo(
          positionsBefore[index].y,
        );
      });
    });

    it('moves the whole outside fragment as one piece', () => {
      const { struct, sgroupId, atomIds } = createChainWithMonomerInTheMiddle();
      const outsideFragment = [atomIds[5], atomIds[6], atomIds[7]];
      const positionsBefore = outsideFragment.map(
        (atomId) => new Vec2(struct.atoms.get(atomId)!.pp),
      );

      setExpandMonomerSGroup(createRestruct(struct), sgroupId, {
        expanded: false,
      });

      const shifts = outsideFragment.map((atomId, index) =>
        Vec2.diff(struct.atoms.get(atomId)!.pp, positionsBefore[index]),
      );
      shifts.forEach((shift) => {
        expect(shift.x).toBeCloseTo(shifts[0].x);
        expect(shift.y).toBeCloseTo(shifts[0].y);
      });
    });
  });

  it('keeps connected monomers in one fragment after removing abbreviations', () => {
    const struct = new Struct();
    const atom1Id = struct.atoms.add(
      new Atom({ label: 'P', pp: new Vec2(0, 0) }),
    );
    const atom2Id = struct.atoms.add(
      new Atom({ label: 'P', pp: new Vec2(1, 0) }),
    );
    const bondId = struct.bonds.add(
      new Bond({
        begin: atom1Id,
        end: atom2Id,
        type: Bond.PATTERN.TYPE.SINGLE,
      }),
    );
    struct.bondInitHalfBonds(bondId);
    struct.initNeighbors();

    const firstMonomerSGroupId = createMonomerSGroup(struct, atom1Id);
    const secondMonomerSGroupId = createMonomerSGroup(struct, atom2Id);

    const options = {
      scale: 40,
      width: 100,
      height: 100,
    } as unknown as RenderOptions;
    const render = new Render(document as unknown as HTMLElement, options);
    const restruct = new ReStruct(struct, render);

    fromSgroupDeletion(restruct, firstMonomerSGroupId);
    fromSgroupDeletion(restruct, secondMonomerSGroupId);

    expect(struct.atoms.get(atom1Id)?.fragment).toBe(
      struct.atoms.get(atom2Id)?.fragment,
    );

    const moleculeNodes = prepareStructForKet(struct).filter(
      (item) => item.type === 'molecule',
    );

    expect(moleculeNodes).toHaveLength(1);
    expect(moleculeNodes[0].fragment?.atoms.size).toBe(2);
    expect(moleculeNodes[0].fragment?.bonds.size).toBe(1);
  });

  it('preserves the leaving atom element when removing a collapsed monomer', () => {
    const struct = new Struct();
    const monomer = new Peptide({
      ...peptideMonomerItem,
      props: {
        ...peptideMonomerItem.props,
        MonomerCaps: { R2: 'OH' },
      },
    });
    monomer.monomerItem.expanded = false;
    const sgroup = new MonomerMicromolecule(SGroup.TYPES.SUP, monomer);
    const sgroupId = struct.sgroups.add(sgroup);
    sgroup.id = sgroupId;
    sgroup.data.expanded = false;
    sgroup.pp = new Vec2(0, 0);

    const attachmentAtomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0) }),
    );
    const leavingAtomId = struct.atoms.add(
      new Atom({ label: 'O', rglabel: 2, pp: new Vec2(1, 0) }),
    );
    struct.atomAddToSGroup(sgroupId, attachmentAtomId);
    struct.atomAddToSGroup(sgroupId, leavingAtomId);
    sgroup.addAttachmentPoint(
      new SGroupAttachmentPoint(attachmentAtomId, leavingAtomId, undefined, 2),
    );

    const bond = new Bond({
      begin: attachmentAtomId,
      end: leavingAtomId,
      type: Bond.PATTERN.TYPE.SINGLE,
    });
    const bondId = struct.bonds.add(bond);
    struct.bondInitHalfBonds(bondId, bond);
    struct.initNeighbors();

    fromSgroupDeletion(createRestruct(struct), sgroupId);

    expect(struct.atoms.get(leavingAtomId)?.label).toBe('O');
    expect(struct.atoms.get(leavingAtomId)?.rglabel).toBeNull();
  });

  it('keeps the connected monomer intact when removing grouping is undone', () => {
    const struct = new Struct();
    const atom1Id = struct.atoms.add(
      new Atom({ label: 'P', pp: new Vec2(0, 0) }),
    );
    const atom2Id = struct.atoms.add(
      new Atom({ label: 'P', pp: new Vec2(1, 0) }),
    );
    const bondId = struct.bonds.add(
      new Bond({
        begin: atom1Id,
        end: atom2Id,
        type: Bond.PATTERN.TYPE.SINGLE,
      }),
    );
    struct.bondInitHalfBonds(bondId);
    struct.initNeighbors();

    const firstMonomerSGroupId = createMonomerSGroup(struct, atom1Id);
    const secondMonomerSGroupId = createMonomerSGroup(struct, atom2Id);
    const restruct = createRestruct(struct);

    const undoAction = fromSgroupDeletion(restruct, firstMonomerSGroupId);
    undoAction.perform(restruct);

    expect(struct.sgroups.get(secondMonomerSGroupId)?.atoms).toEqual([atom2Id]);
    expect(struct.getGroupFromAtomId(atom2Id)?.id).toBe(secondMonomerSGroupId);
    expect(struct.getGroupFromAtomId(atom1Id)).toBeInstanceOf(
      MonomerMicromolecule,
    );
    expect(struct.frags.has(-1)).toBe(false);
  });
});

describe('fromSgroupDeletion with hydrogen bonds', () => {
  const createHydrogenBondedPair = () => {
    const struct = new Struct();
    const firstAtomId = struct.atoms.add(
      new Atom({ label: 'N', pp: new Vec2(0, 0) }),
    );
    const secondAtomId = struct.atoms.add(
      new Atom({ label: 'N', pp: new Vec2(1, 0) }),
    );
    const bondId = struct.bonds.add(
      new Bond({
        begin: firstAtomId,
        end: secondAtomId,
        type: Bond.PATTERN.TYPE.HYDROGEN,
      }),
    );
    struct.bondInitHalfBonds(bondId);
    struct.initNeighbors();

    return { struct, firstAtomId, secondAtomId, bondId };
  };

  it('removes the hydrogen bond and keeps paired monomers in separate fragments', () => {
    const { struct, firstAtomId, secondAtomId } = createHydrogenBondedPair();
    const firstSGroupId = createMonomerSGroup(struct, firstAtomId);
    const secondSGroupId = createMonomerSGroup(struct, secondAtomId);
    const restruct = createRestruct(struct);

    fromSgroupDeletion(restruct, firstSGroupId);
    fromSgroupDeletion(restruct, secondSGroupId);

    expect(struct.bonds.size).toBe(0);
    expect(struct.atoms.get(firstAtomId)?.fragment).not.toBe(
      struct.atoms.get(secondAtomId)?.fragment,
    );
  });

  it('restores the hydrogen bond when removing grouping is undone', () => {
    const { struct, firstAtomId, secondAtomId, bondId } =
      createHydrogenBondedPair();
    const firstSGroupId = createMonomerSGroup(struct, firstAtomId);
    createMonomerSGroup(struct, secondAtomId);
    const restruct = createRestruct(struct);

    fromSgroupDeletion(restruct, firstSGroupId).perform(restruct);

    expect(struct.bonds.get(bondId)?.type).toBe(Bond.PATTERN.TYPE.HYDROGEN);
  });

  it('keeps the leaving atom when only a hydrogen bond ends on the attachment atom', () => {
    const { struct, firstAtomId, secondAtomId } = createHydrogenBondedPair();
    const leavingAtomId = struct.atoms.add(
      new Atom({ label: 'O', rglabel: 2, pp: new Vec2(0, 1) }),
    );
    const leavingBondId = struct.bonds.add(
      new Bond({
        begin: firstAtomId,
        end: leavingAtomId,
        type: Bond.PATTERN.TYPE.SINGLE,
      }),
    );
    struct.bondInitHalfBonds(leavingBondId);
    struct.initNeighbors();
    const firstSGroupId = createMonomerSGroup(struct, firstAtomId);
    struct.atomAddToSGroup(firstSGroupId, leavingAtomId);
    struct.sgroups
      .get(firstSGroupId)
      ?.addAttachmentPoint(
        new SGroupAttachmentPoint(firstAtomId, leavingAtomId, undefined, 2),
      );
    createMonomerSGroup(struct, secondAtomId);

    fromSgroupDeletion(createRestruct(struct), firstSGroupId);

    expect(struct.atoms.has(leavingAtomId)).toBe(true);
    expect(struct.bonds.has(leavingBondId)).toBe(true);
  });

  it('keeps a hydrogen bond when a non-monomer S-group is removed', () => {
    const { struct, firstAtomId, bondId } = createHydrogenBondedPair();
    const sgroup = new SGroup(SGroup.TYPES.DAT);
    const sgroupId = struct.sgroups.add(sgroup);
    sgroup.id = sgroupId;
    struct.atomAddToSGroup(sgroupId, firstAtomId);

    fromSgroupDeletion(createRestruct(struct), sgroupId);

    expect(struct.bonds.get(bondId)?.type).toBe(Bond.PATTERN.TYPE.HYDROGEN);
  });
});

describe('fromSgroupDeletion', () => {
  /**
   * A two-atom monomer C0-C1 whose attachment atom C0 is bonded to a plain
   * outside atom N. The monomer's label sits between its atoms, at (1, 0), so
   * while it is collapsed N is drawn next to the label.
   */
  const buildMonomerWithOutsideNeighbor = ({
    expanded,
  }: {
    expanded: boolean;
  }) => {
    const struct = new Struct();
    const attachmentAtomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0) }),
    );
    const innerAtomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(2, 0) }),
    );
    const outsideAtomId = struct.atoms.add(
      new Atom({ label: 'N', pp: new Vec2(-1, 0) }),
    );
    [
      [attachmentAtomId, innerAtomId],
      [attachmentAtomId, outsideAtomId],
    ].forEach(([begin, end]) => {
      const bond = new Bond({ begin, end, type: Bond.PATTERN.TYPE.SINGLE });
      const bondId = struct.bonds.add(bond);
      struct.bondInitHalfBonds(bondId, bond);
    });
    struct.initNeighbors();

    const sgroupId = createMonomerSGroup(struct, attachmentAtomId);
    struct.atomAddToSGroup(sgroupId, innerAtomId);
    addAttachmentPoint(struct, sgroupId, attachmentAtomId, 1);
    const sgroup = struct.sgroups.get(sgroupId);
    if (sgroup) {
      sgroup.data.expanded = expanded;
      sgroup.pp = new Vec2(1, 0);
    }

    const restruct = createRestruct(struct);

    return {
      struct,
      restruct,
      sgroupId,
      attachmentAtomId,
      innerAtomId,
      outsideAtomId,
    };
  };

  it('moves the neighbors of a collapsed monomer the same way "Expand monomer" does (#11312)', () => {
    const { struct, restruct, sgroupId, attachmentAtomId, outsideAtomId } =
      buildMonomerWithOutsideNeighbor({ expanded: false });

    fromSgroupDeletion(restruct, sgroupId);

    expect(struct.sgroups.has(sgroupId)).toBe(false);
    expect(struct.atoms.get(attachmentAtomId)?.pp).toEqual(new Vec2(0, 0));
    // Shifted by attachment atom - contracted label = (0, 0) - (1, 0), which
    // keeps the C0-N bond at its original length.
    expect(struct.atoms.get(outsideAtomId)?.pp).toEqual(new Vec2(-2, 0));
  });

  it('does not move the neighbors of an already expanded monomer', () => {
    const { struct, restruct, sgroupId, outsideAtomId } =
      buildMonomerWithOutsideNeighbor({ expanded: true });

    fromSgroupDeletion(restruct, sgroupId);

    expect(struct.atoms.get(outsideAtomId)?.pp).toEqual(new Vec2(-1, 0));
  });

  it('moves nothing before the caller performs the action (shouldPerform = false)', () => {
    const { struct, restruct, sgroupId, outsideAtomId } =
      buildMonomerWithOutsideNeighbor({ expanded: false });

    const action = fromSgroupDeletion(restruct, sgroupId, false);

    expect(struct.atoms.get(outsideAtomId)?.pp).toEqual(new Vec2(-1, 0));
    expect(struct.sgroups.has(sgroupId)).toBe(true);

    action.perform(restruct);

    expect(struct.atoms.get(outsideAtomId)?.pp).toEqual(new Vec2(-2, 0));
  });

  it('undoes the neighbor move together with the grouping removal (#11311)', () => {
    const { struct, restruct, sgroupId, outsideAtomId } =
      buildMonomerWithOutsideNeighbor({ expanded: false });

    const inverted = fromSgroupDeletion(restruct, sgroupId);
    inverted.perform(restruct);

    expect(struct.sgroups.has(sgroupId)).toBe(true);
    expect(struct.atoms.get(outsideAtomId)?.pp).toEqual(new Vec2(-1, 0));
  });

  it('recalculates hydrogens of the group atoms (#11314)', () => {
    const { struct, restruct, sgroupId, attachmentAtomId } =
      buildMonomerWithOutsideNeighbor({ expanded: false });
    // Stale values, as if computed while the atoms were hidden by the grouping.
    const attachmentAtom = struct.atoms.get(attachmentAtomId);
    if (attachmentAtom) {
      attachmentAtom.implicitH = 99;
      attachmentAtom.badConn = true;
    }

    fromSgroupDeletion(restruct, sgroupId);

    expect(struct.atoms.get(attachmentAtomId)?.implicitH).toBe(2);
    expect(struct.atoms.get(attachmentAtomId)?.badConn).toBe(false);
  });
});

describe('star atoms at the ends of an SRU polymer', () => {
  const createPolymer = () => {
    const struct = new Struct();
    const atomIds = createZigZagChain(struct, 7);
    struct.initNeighbors();
    struct.setImplicitHydrogen();
    const restruct = createRestruct(struct);
    const endAtom = struct.atoms.get(atomIds[6]);
    const sgroupId = struct.sgroups.newId();

    fromSgroupAddition(
      restruct,
      SGroup.TYPES.SRU,
      atomIds.slice(0, 6),
      {},
      sgroupId,
      [],
    );

    return { struct, restruct, atomIds, endAtom, sgroupId };
  };

  it('has no implicit hydrogens on the star atom', () => {
    const { endAtom } = createPolymer();

    expect(endAtom?.label).toBe('*');
    expect(endAtom?.implicitH).toBe(0);
  });

  it('gets the hydrogens of the carbon back when the polymer is removed', () => {
    const { restruct, endAtom, sgroupId } = createPolymer();

    fromSgroupDeletion(restruct, sgroupId);

    expect(endAtom?.label).toBe('C');
    expect(endAtom?.implicitH).toBe(3);
  });

  it('keeps the star atom when the polymer is edited', () => {
    const { struct, restruct, atomIds, endAtom, sgroupId } = createPolymer();

    fromSgroupAddition(
      restruct,
      SGroup.TYPES.SRU,
      atomIds.slice(0, 6),
      { subscript: 'm' },
      struct.sgroups.newId(),
      [],
    );
    fromSgroupDeletion(restruct, sgroupId);

    expect(endAtom?.label).toBe('*');
    expect(endAtom?.implicitH).toBe(0);
  });
});
