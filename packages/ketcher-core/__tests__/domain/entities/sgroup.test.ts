import { vi } from 'vitest';
import type { ReStruct } from 'application/render/restruct';
import { restruct } from '../../mock-data';
import { Bond, SGroup } from 'domain/entities';
import { Render } from 'application/render';
import { createExpandedMonomerSGroupFixture } from '../../helpers/expandedMonomerSGroup';
import { Atom } from 'domain/entities/atom';
import { Box2Abs } from 'domain/entities/box2Abs';
import type {
  StructAtomsAndBondsAccess,
  StructBondEndpointAccess,
} from 'domain/entities/bond';
import { Pile } from 'domain/entities/pile';
import { Pool } from 'domain/entities/pool';
import { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';

describe('sgroup should calculate S-Group bounding box correctly', () => {
  it('should calculate S-Group attachments points bounding box', () => {
    const render = {
      ctab: restruct as unknown as ReStruct,
    } as unknown as Render;
    const sGroup = new SGroup('MUL');
    sGroup.atoms = [0, 1, 2, 3, 4];
    const attachmentsSpy = vi.spyOn(
      render.ctab,
      'getRGroupAttachmentPointsVBoxByAtomIds',
    );
    SGroup.bracketPos(sGroup, new Struct(), undefined, render);
    expect(attachmentsSpy).toHaveBeenCalled();
  });

  it('excludes hidden leaving-group atoms from expanded monomer bracketBox', () => {
    const { struct, sGroup, visibleAtomId } =
      createExpandedMonomerSGroupFixture({
        leavingAtomPosition: new Vec2(0, -10),
        connectToNeighbor: true,
      });

    const render = new Render(document.createElement('div'), {});
    const attachmentsSpy = vi
      .spyOn(render.ctab, 'getRGroupAttachmentPointsVBoxByAtomIds')
      .mockReturnValue(null);

    SGroup.bracketPos(sGroup, struct, undefined, render);

    expect(sGroup.bracketBox).not.toBeNull();
    // Should wrap only visibleAtomId at (10, 0), not the leaving atom at (0, -10).
    expect(sGroup.bracketBox?.p0.x).toBeGreaterThan(9);
    expect(sGroup.bracketBox?.p0.y).toBeGreaterThan(-1);
    expect(sGroup.bracketBox?.p1.x).toBeLessThan(11);
    expect(sGroup.bracketBox?.p1.y).toBeLessThan(1);
    expect(attachmentsSpy).toHaveBeenCalledWith([visibleAtomId]);
  });

  it('keeps visible (unconnected) leaving-group atoms in expanded monomer bracketBox', () => {
    const { struct, sGroup } = createExpandedMonomerSGroupFixture({
      leavingAtomPosition: new Vec2(9, 0),
    });

    const render = new Render(document.createElement('div'), {});

    SGroup.bracketPos(sGroup, struct, undefined, render);

    expect(sGroup.bracketBox).not.toBeNull();
    // Should include the leaving atom at (9, 0) as well as visibleAtomId at (10, 0).
    expect(sGroup.bracketBox?.p0.x).toBeLessThan(9);
    expect(sGroup.bracketBox?.p1.x).toBeGreaterThan(10);
  });
});

const createSuperatomSGroup = (
  name: SGroup['data']['name'],
  sgroupClass: SGroup['data']['class'],
): SGroup => {
  const sgroup = new SGroup(SGroup.TYPES.SUP);

  sgroup.data.name = name;
  sgroup.data.class = sgroupClass;

  return sgroup;
};

describe('SGroup.superatomLabel getter', () => {
  it('returns the trimmed name when present', () => {
    const sgroup = createSuperatomSGroup('  Boc  ', undefined);
    expect(sgroup.superatomLabel).toBe('Boc');
  });

  it('resolves SUGAR/BASE/PHOSPHATE nucleotide component classes to their labels when name is empty', () => {
    expect(createSuperatomSGroup('', 'SUGAR').superatomLabel).toBe('Sugar');
    expect(createSuperatomSGroup('', 'BASE').superatomLabel).toBe('Base');
    expect(createSuperatomSGroup('', 'PHOSPHATE').superatomLabel).toBe(
      'Phosphate',
    );
  });

  it('resolves nucleotide component classes when name is whitespace-only', () => {
    const sgroup = createSuperatomSGroup('   ', 'SUGAR');
    expect(sgroup.superatomLabel).toBe('Sugar');
  });

  it('prefers an explicit non-empty name over the class label', () => {
    const sgroup = createSuperatomSGroup('CustomSugar', 'SUGAR');
    expect(sgroup.superatomLabel).toBe('CustomSugar');
  });

  it('returns an empty string when there is neither a name nor a known class', () => {
    expect(createSuperatomSGroup('', undefined).superatomLabel).toBe('');
    expect(createSuperatomSGroup('', 'UNKNOWN_CLASS').superatomLabel).toBe('');
    expect(createSuperatomSGroup('', 'constructor').superatomLabel).toBe('');
    expect(createSuperatomSGroup('', 'toString').superatomLabel).toBe('');
  });
});

describe('sgroup non-null assertion replacements', () => {
  it('should clone with remapped atom ids when remap is complete', () => {
    const sGroup = new SGroup('MUL');
    sGroup.atoms = [1, 2];
    const remapped = new Map([
      [1, 10],
      [2, 20],
    ]);

    const clone = SGroup.clone(sGroup, remapped);

    expect(clone.atoms).toEqual([10, 20]);
  });

  it('should throw when cloning with missing atom remap', () => {
    const sGroup = new SGroup('MUL');
    sGroup.atoms = [1];

    expect(() => SGroup.clone(sGroup, new Map())).toThrow(
      'SGroup.clone: missing remapped atom id for 1',
    );
  });

  it('should throw when updateOffset is called without bracket box', () => {
    const sGroup = new SGroup('MUL');

    expect(() => sGroup.updateOffset(new Vec2(1, 1))).toThrow(
      'SGroup.updateOffset: bracketBox is required',
    );
  });

  it('should throw when second cross bond is not found in bonds pool', () => {
    const atomSet = new Pile<number>();
    const bb = new Box2Abs(new Vec2(0, 0), new Vec2(1, 1));
    const bonds = new Pool<Bond>();
    const existingBondId = bonds.add(
      new Bond({ begin: 0, end: 1, type: Bond.PATTERN.TYPE.SINGLE }),
    );

    expect(() =>
      SGroup.getBracketParameters(
        { bonds } as StructAtomsAndBondsAccess & StructBondEndpointAccess,
        { 0: [existingBondId], 1: [existingBondId + 1] },
        atomSet,
        bb,
      ),
    ).toThrow(
      `SGroup.getBracketParameters: second cross-bond ${
        existingBondId + 1
      } is not found`,
    );
  });

  it('should throw when first cross bond is not found in bonds pool', () => {
    const atomSet = new Pile<number>();
    const bb = new Box2Abs(new Vec2(0, 0), new Vec2(1, 1));
    const bonds = new Pool<Bond>();
    const existingBondId = bonds.add(
      new Bond({ begin: 0, end: 1, type: Bond.PATTERN.TYPE.SINGLE }),
    );

    expect(() =>
      SGroup.getBracketParameters(
        { bonds } as StructAtomsAndBondsAccess & StructBondEndpointAccess,
        { 0: [existingBondId + 1], 1: [existingBondId] },
        atomSet,
        bb,
      ),
    ).toThrow(
      `SGroup.getBracketParameters: first cross-bond ${
        existingBondId + 1
      } is not found`,
    );
  });

  it('should throw when else-branch cross bond id has no matching bond', () => {
    const atomSet = new Pile<number>();
    const bb = new Box2Abs(new Vec2(0, 0), new Vec2(1, 1));
    const bonds = new Pool<Bond>();

    expect(() =>
      SGroup.getBracketParameters(
        { bonds } as StructAtomsAndBondsAccess & StructBondEndpointAccess,
        { 0: [1, 2] },
        atomSet,
        bb,
      ),
    ).toThrow('SGroup.getBracketParameters: cross-bond 1 is not found');
  });

  it('should throw when mass centre uses missing atom id', () => {
    const atoms = new Pool<Atom>();
    expect(() => SGroup.getMassCentre({ atoms }, [1])).toThrow(
      'SGroup.getMassCentre: atom 1 is not found',
    );
  });
});

describe('SGroup.calculatePP', () => {
  // Each atom of an Atom- or Bond-context S-group adds a box that reaches
  // 0.15 past the atom on every side.
  const atomBoxMargin = 0.15;

  function dataSGroup(context: string) {
    const struct = new Struct();
    const sGroup = new SGroup(SGroup.TYPES.DAT);
    sGroup.data.context = context;
    sGroup.data.fieldName = 'Comment';
    sGroup.atoms = [new Vec2(1, 2), new Vec2(3, 5)].map((pp) =>
      struct.atoms.add(new Atom({ label: 'C', pp })),
    );
    sGroup.bracketBox = new Box2Abs(new Vec2(0, 0), new Vec2(4, 6));
    struct.sgroups.add(sGroup);

    return { struct, sGroup };
  }

  it('places an Atom-context descriptor at the top-left corner of the atom boxes', () => {
    const { struct, sGroup } = dataSGroup('Atom');

    sGroup.calculatePP(struct);

    expect(sGroup.pp?.x).toBeCloseTo(1 - atomBoxMargin);
    expect(sGroup.pp?.y).toBeCloseTo(2 - atomBoxMargin);
  });

  it('places a Bond-context descriptor at the centre of the atom boxes', () => {
    const { struct, sGroup } = dataSGroup('Bond');

    sGroup.calculatePP(struct);

    expect(sGroup.pp?.x).toBeCloseTo(2);
    expect(sGroup.pp?.y).toBeCloseTo(3.5);
  });

  it.each(['Fragment', 'Multifragment', 'Group'])(
    'places a %s-context descriptor half a unit past the bottom-right corner of the bracket box',
    (context) => {
      const { struct, sGroup } = dataSGroup(context);

      sGroup.calculatePP(struct);

      expect(sGroup.pp?.x).toBeCloseTo(4.5);
      expect(sGroup.pp?.y).toBeCloseTo(6.5);
    },
  );
});
