import { Action } from 'application/editor/actions/action';
import { fromFragmentDeletion } from 'application/editor/actions/erase';
import { StereoLabelMove } from 'application/editor/operations';
import { Render } from 'application/render';
import { ReStruct } from 'application/render/restruct';
import type { RenderOptions } from 'application/render/render.types';
import { Atom, Bond, Struct, Vec2 } from 'domain/entities';
import { KetSerializer, MolSerializer } from 'domain/serializers';

function createRestruct() {
  const struct = new Struct();
  const a1 = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(0, 0), fragment: 0 }),
  );
  const a2 = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(1, 0), fragment: 0 }),
  );
  const bid = struct.bonds.add(
    new Bond({ type: Bond.PATTERN.TYPE.DOUBLE, begin: a1, end: a2 }),
  );
  struct.initHalfBonds();
  struct.initNeighbors();
  struct.updateHalfBonds(Array.from(struct.atoms.keys()));

  const options = {
    scale: 40,
    width: 100,
    height: 100,
  } as unknown as RenderOptions;
  const render = new Render(document as unknown as HTMLElement, options);
  const restruct = new ReStruct(struct, render);
  restruct.assignConnectedComponents();
  return { restruct, struct, a1, a2, bid };
}

function move(restruct: ReStruct, operation: StereoLabelMove): Action {
  const action = new Action();
  action.addOp(operation);
  return action.perform(restruct);
}

describe('stereo label offsets on Atom and Bond', () => {
  it('are absent by default', () => {
    const atom = new Atom({ label: 'C' });
    const bond = new Bond({ type: 1, begin: 0, end: 1 });
    expect(atom.cipLabelOffset).toBeUndefined();
    expect(atom.stereoLabelOffset).toBeUndefined();
    expect(bond.cipLabelOffset).toBeUndefined();
  });

  it('are copied by the constructor and clone(), as new vectors', () => {
    const offset = new Vec2(1, 2);
    const atom = new Atom({
      label: 'C',
      cipLabelOffset: offset,
      stereoLabelOffset: new Vec2(3, 4),
    });
    const bond = new Bond({
      type: 1,
      begin: 0,
      end: 1,
      cipLabelOffset: new Vec2(5, 6),
    });

    const atomClone = atom.clone();
    const bondClone = bond.clone();

    expect(atom.cipLabelOffset).toEqual(new Vec2(1, 2));
    expect(atom.cipLabelOffset).not.toBe(offset);
    expect(atomClone.cipLabelOffset).toEqual(new Vec2(1, 2));
    expect(atomClone.cipLabelOffset).not.toBe(atom.cipLabelOffset);
    expect(atomClone.stereoLabelOffset).toEqual(new Vec2(3, 4));
    expect(bondClone.cipLabelOffset).toEqual(new Vec2(5, 6));
  });

  it('are not written to KET or MOL', () => {
    const { struct, a1, bid } = createRestruct();
    const before = {
      ket: new KetSerializer().serialize(struct),
      mol: new MolSerializer().serialize(struct),
    };

    const atom = struct.atoms.get(a1);
    const bond = struct.bonds.get(bid);
    if (!atom || !bond) throw new Error('fixture missing');
    atom.cipLabelOffset = new Vec2(1, 1);
    atom.stereoLabelOffset = new Vec2(2, 2);
    bond.cipLabelOffset = new Vec2(3, 3);

    expect(new KetSerializer().serialize(struct)).toBe(before.ket);
    expect(new MolSerializer().serialize(struct)).toBe(before.mol);
  });
});

describe('StereoLabelMove', () => {
  it('moves the CIP label of an atom and undoes the move', () => {
    const { restruct, struct, a1 } = createRestruct();

    const undo = move(
      restruct,
      new StereoLabelMove('atoms', a1, 'cip', new Vec2(1, 2)),
    );
    expect(struct.atoms.get(a1)?.cipLabelOffset).toEqual(new Vec2(1, 2));
    expect(struct.atoms.get(a1)?.stereoLabelOffset).toBeUndefined();

    const redo = undo.perform(restruct);
    expect(struct.atoms.get(a1)?.cipLabelOffset).toBeUndefined();

    redo.perform(restruct);
    expect(struct.atoms.get(a1)?.cipLabelOffset).toEqual(new Vec2(1, 2));
  });

  it('moves the enhanced-stereo label of an atom on its own field', () => {
    const { restruct, struct, a1 } = createRestruct();

    move(
      restruct,
      new StereoLabelMove('atoms', a1, 'enhanced', new Vec2(1, 0)),
    );

    expect(struct.atoms.get(a1)?.stereoLabelOffset).toEqual(new Vec2(1, 0));
    expect(struct.atoms.get(a1)?.cipLabelOffset).toBeUndefined();
  });

  it('adds up successive moves of the same label', () => {
    const { restruct, struct, a1 } = createRestruct();

    move(restruct, new StereoLabelMove('atoms', a1, 'cip', new Vec2(1, 0)));
    move(restruct, new StereoLabelMove('atoms', a1, 'cip', new Vec2(0, 2)));

    expect(struct.atoms.get(a1)?.cipLabelOffset).toEqual(new Vec2(1, 2));
  });

  it('moves the CIP label of a bond and undoes the move', () => {
    const { restruct, struct, bid } = createRestruct();

    const undo = move(
      restruct,
      new StereoLabelMove('bonds', bid, 'cip', new Vec2(-1, 1)),
    );
    expect(struct.bonds.get(bid)?.cipLabelOffset).toEqual(new Vec2(-1, 1));

    undo.perform(restruct);
    expect(struct.bonds.get(bid)?.cipLabelOffset).toBeUndefined();
  });

  it('ignores an enhanced label on a bond, which has none', () => {
    const { restruct, struct, bid } = createRestruct();

    move(
      restruct,
      new StereoLabelMove('bonds', bid, 'enhanced', new Vec2(1, 1)),
    );

    expect(struct.bonds.get(bid)?.cipLabelOffset).toBeUndefined();
  });

  it('does nothing when the owner no longer exists', () => {
    const { restruct } = createRestruct();

    expect(() =>
      move(restruct, new StereoLabelMove('atoms', 99, 'cip', new Vec2(1, 1))),
    ).not.toThrow();
    expect(() =>
      move(restruct, new StereoLabelMove('bonds', 99, 'cip', new Vec2(1, 1))),
    ).not.toThrow();
  });

  it('is dummy only for a zero delta', () => {
    expect(
      new StereoLabelMove('atoms', 0, 'cip', new Vec2(0, 0)).isDummy(),
    ).toBe(true);
    expect(
      new StereoLabelMove('atoms', 0, 'cip', new Vec2(0, 1)).isDummy(),
    ).toBe(false);
  });

  it('inverts to the negated delta', () => {
    const inverted = new StereoLabelMove(
      'bonds',
      3,
      'cip',
      new Vec2(2, -1),
    ).invert();

    expect(inverted).toBeInstanceOf(StereoLabelMove);
    const { owner, id, kind, delta } = inverted.data;
    expect({ owner, id, kind }).toEqual({ owner: 'bonds', id: 3, kind: 'cip' });
    expect([delta.x, delta.y]).toEqual([-2, 1]);
  });
});

describe('moved stereo label survives delete and undo', () => {
  it('restores an atom label offset when the atom deletion is undone', () => {
    const { restruct, struct, a1 } = createRestruct();
    const undoMove = move(
      restruct,
      new StereoLabelMove('atoms', a1, 'cip', new Vec2(1, 2)),
    );
    move(
      restruct,
      new StereoLabelMove('atoms', a1, 'enhanced', new Vec2(3, 0)),
    );

    const undoDelete = fromFragmentDeletion(restruct, { atoms: [a1] });
    expect(struct.atoms.has(a1)).toBe(false);

    undoDelete.perform(restruct);
    expect(struct.atoms.get(a1)?.cipLabelOffset).toEqual(new Vec2(1, 2));
    expect(struct.atoms.get(a1)?.stereoLabelOffset).toEqual(new Vec2(3, 0));

    undoMove.perform(restruct);
    expect(struct.atoms.get(a1)?.cipLabelOffset).toBeUndefined();
  });

  it('restores a bond label offset when the bond deletion is undone', () => {
    const { restruct, struct, bid } = createRestruct();
    const undoMove = move(
      restruct,
      new StereoLabelMove('bonds', bid, 'cip', new Vec2(0, 1)),
    );

    const undoDelete = fromFragmentDeletion(restruct, { bonds: [bid] });
    expect(struct.bonds.has(bid)).toBe(false);

    undoDelete.perform(restruct);
    expect(struct.bonds.get(bid)?.cipLabelOffset).toEqual(new Vec2(0, 1));

    undoMove.perform(restruct);
    expect(struct.bonds.get(bid)?.cipLabelOffset).toBeUndefined();
  });
});
