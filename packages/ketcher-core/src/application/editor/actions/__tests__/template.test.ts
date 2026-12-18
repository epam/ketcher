import { fromTemplateOnBondAction } from '../template';
import type { EditorTemplate } from '../template.types';
import { ReAtom, ReStruct, Render } from 'application/render';
import type { RenderOptions } from 'application/render/render.types';
import { Atom, Bond, Struct, Vec2 } from 'domain/entities';

function createReStruct(struct: Struct): ReStruct {
  const options = {
    microModeScale: 20,
    width: 100,
    height: 100,
  } as RenderOptions;
  const render = new Render(document as unknown as HTMLElement, options);
  return new ReStruct(struct, render);
}

function syncVisibleAtoms(restruct: ReStruct): void {
  restruct.visibleAtoms.clear();
  restruct.molecule.atoms.forEach((atom, atomId) => {
    restruct.visibleAtoms.set(atomId, new ReAtom(atom));
  });
}

function addHexagon(struct: Struct, center: Vec2): number[] {
  const points = [
    new Vec2(center.x - Math.sqrt(3) / 2, center.y + 0.5),
    new Vec2(center.x, center.y + 1),
    new Vec2(center.x + Math.sqrt(3) / 2, center.y + 0.5),
    new Vec2(center.x + Math.sqrt(3) / 2, center.y - 0.5),
    new Vec2(center.x, center.y - 1),
    new Vec2(center.x - Math.sqrt(3) / 2, center.y - 0.5),
  ];
  const atomIds = points.map((point) =>
    struct.atoms.add(new Atom({ label: 'C', pp: point, fragment: 0 })),
  );

  atomIds.forEach((atomId, index) => {
    struct.bonds.add(
      new Bond({
        begin: atomId,
        end: atomIds[(index + 1) % atomIds.length],
        type: Bond.PATTERN.TYPE.SINGLE,
      }),
    );
  });

  return atomIds;
}

function createBenzeneTemplate(): EditorTemplate {
  const molecule = new Struct();
  molecule.name = 'Benzene';
  const atomIds = addHexagon(molecule, new Vec2(0, 0));

  const bondId = molecule.bonds.keyOf(
    [...molecule.bonds.values()].find(
      (bond) =>
        Math.abs(
          (molecule.atoms.get(bond.begin)?.pp.x ?? 0) - 0.8660254037844386,
        ) < 0.01 &&
        Math.abs(
          (molecule.atoms.get(bond.end)?.pp.x ?? 0) - 0.8660254037844386,
        ) < 0.01,
    ) as Bond,
  );
  if (bondId === null) {
    throw new Error('Benzene template right bond was not found');
  }

  return {
    molecule,
    aid: atomIds[0],
    bid: bondId,
    angle0: 0,
  };
}

function findRightmostBond(struct: Struct): number {
  let selectedBondId = -1;
  let selectedX = -Infinity;

  struct.bonds.forEach((bond, bondId) => {
    const begin = struct.atoms.get(bond.begin);
    const end = struct.atoms.get(bond.end);
    if (!begin || !end) {
      return;
    }

    const maxX = Math.max(begin.pp.x, end.pp.x);
    if (maxX > selectedX) {
      selectedX = maxX;
      selectedBondId = bondId;
    }
  });

  return selectedBondId;
}

describe('Benzene template placement', () => {
  it('keeps repeated fused rings geometrically symmetric', () => {
    const struct = new Struct();
    addHexagon(struct, new Vec2(0, 0));
    struct.atoms.forEach((atom) => {
      atom.pp = atom.pp.rotate(0.001);
    });
    const restruct = createReStruct(struct);
    const template = createBenzeneTemplate();
    syncVisibleAtoms(restruct);

    for (let ring = 0; ring < 12; ring++) {
      const bondId = findRightmostBond(struct);
      expect(bondId).not.toBe(-1);

      const [action] = fromTemplateOnBondAction(
        restruct,
        template,
        bondId,
        {},
        false,
        true,
      );
      action.perform(restruct);
      syncVisibleAtoms(restruct);
    }

    const yCoordinates = [...struct.atoms.values()].map((atom) => atom.pp.y);
    const canonicalYValues = new Set([-1, -0.5, 0, 0.5, 1]);

    yCoordinates.forEach((y) => {
      expect(
        [...canonicalYValues].some(
          (canonicalY) => Math.abs(y - canonicalY) < 0.002,
        ),
      ).toBe(true);
    });
  });
});
