import {
  Atom,
  Bond,
  SGroup,
  SGroupAttachmentPoint,
  Struct,
  Vec2,
} from 'domain/entities';
import { getContractedGroupLabel, getGroupLabelShifts } from '../groupFormula';

const FROM_LEFT = new Vec2(1, 0);
const FROM_RIGHT = new Vec2(-1, 0);

/** A group with these atoms, bonded to carbons that lie in these directions. */
function createGroup(name: string, labels: string[], bonds: Vec2[]) {
  const struct = new Struct();
  const atomIds = labels.map((label) =>
    struct.atoms.add(new Atom({ label, pp: new Vec2(0, 0) })),
  );

  bonds.forEach((direction) => {
    const neighborId = struct.atoms.add(
      new Atom({ label: 'C', pp: direction.negated() }),
    );
    struct.bonds.add(
      new Bond({
        begin: neighborId,
        end: atomIds[0],
        type: Bond.PATTERN.TYPE.SINGLE,
      }),
    );
  });

  const sgroup = new SGroup(SGroup.TYPES.SUP);
  sgroup.data.name = name;
  sgroup.data.expanded = false;
  sgroup.addAttachmentPoint(
    new SGroupAttachmentPoint(atomIds[0], undefined, undefined),
  );
  sgroup.id = struct.sgroups.add(sgroup);
  atomIds.forEach((atomId) => struct.atomAddToSGroup(sgroup.id, atomId));
  struct.initHalfBonds();
  struct.initNeighbors();

  return getContractedGroupLabel(struct, sgroup);
}

const toText = ({ parts }: ReturnType<typeof createGroup>) =>
  parts
    .map(({ text, isSubscript }) => (isSubscript ? `_${text}` : text))
    .join('');

describe('getContractedGroupLabel', () => {
  it.each([
    ['NO2', ['N', 'O', 'O'], 'NO_2', 'O_2N'],
    ['CO2Et', ['C', 'O', 'O', 'C', 'C'], 'CO_2Et', 'EtO_2C'],
    ['CO2tBu', ['C', 'O', 'O', 'C'], 'CO_2tBu', 'tBuO_2C'],
    ['CONH2', ['C', 'O', 'N'], 'CONH_2', 'H_2NOC'],
    ['OMe', ['O', 'C'], 'OMe', 'MeO'],
    ['SO2Cl', ['S', 'O', 'O', 'Cl'], 'SO_2Cl', 'ClO_2S'],
    ['CN', ['C', 'N'], 'CN', 'NC'],
    ['C(CH3)3', ['C', 'C', 'C', 'C'], 'C(CH_3)_3', '(CH_3)_3C'],
  ])('turns %s around on the left', (name, labels, usual, turned) => {
    expect(toText(createGroup(name, labels, [FROM_LEFT]))).toBe(usual);
    expect(toText(createGroup(name, labels, [new Vec2(0, 1)]))).toBe(usual);
    expect(toText(createGroup(name, labels, [FROM_RIGHT]))).toBe(turned);
  });

  it.each([
    ['Boc', ['C', 'O', 'O', 'C']],
    ['BOC', ['C', 'O', 'O', 'C']],
    ['TBDMS', ['Si', 'C']],
    ['Ph', ['C', 'C']],
    ['Indole', ['C', 'N']],
  ])('keeps the name %s in one piece', (name, labels) => {
    expect(createGroup(name, labels, [FROM_RIGHT]).parts).toEqual([
      { text: name, isSubscript: false },
    ]);
  });

  it('has the bonded atom at the end of the bond', () => {
    const labels = ['N', 'O', 'O'];

    expect(createGroup('NO2', labels, [FROM_LEFT]).anchorIndex).toBe(0);
    expect(createGroup('NO2', labels, [FROM_RIGHT]).anchorIndex).toBe(2);
  });

  it('centers a formula without bonds, with several, or bonded by its end', () => {
    for (const label of [
      createGroup('SO2', ['S', 'O', 'O'], []),
      createGroup('SO2', ['S', 'O', 'O'], [FROM_LEFT, FROM_RIGHT]),
      createGroup('O2S', ['S', 'O', 'O'], [FROM_RIGHT]),
    ]) {
      expect(label.anchorIndex).toBeUndefined();
      expect(label.parts).toHaveLength(3);
    }
  });
});

describe('getGroupLabelShifts', () => {
  it('puts the anchor, or the middle of the label, at the position', () => {
    expect(getGroupLabelShifts([10, 10, 4], 0)).toEqual([0, 10, 17]);
    expect(getGroupLabelShifts([10, 4, 10], 2)).toEqual([-14, -7, 0]);
    expect(getGroupLabelShifts([10, 10, 4])).toEqual([-7, 3, 10]);
  });
});
