import { type Mock } from 'vitest';
import { AtomRenderer } from '../AtomRenderer';
import {
  AtomLabel,
  type CoreAtomLabel,
  type GenericAtomLabel,
} from 'domain/constants';
import { AtomList } from 'domain/entities/atomList';
import type { Atom } from 'domain/entities/CoreAtom';
import { Vec2 } from 'domain/entities/vec2';
import { doesCIPLabelOverlapBond } from '../CIPLabelPositioning';
import { provideEditorInstance } from 'application/editor/editorSingleton';

// The singleton needs a live canvas; isLabelVisible only reads its viewModel.
vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

/**
 * Helper to call a getter on AtomRenderer without going through the
 * full constructor (which requires a live D3/SVG canvas and editor instance).
 * We set `this.atom` directly on the prototype context using a partial mock.
 */
function callGetter<K extends keyof AtomRenderer>(
  getterName: K,
  atom: Pick<Atom, 'label' | 'properties'>,
): AtomRenderer[K] {
  const descriptor = Object.getOwnPropertyDescriptor(
    AtomRenderer.prototype,
    getterName,
  );
  if (!descriptor?.get) {
    throw new Error(`No getter found for ${String(getterName)}`);
  }
  // Call the getter with a context whose `atom` property is the mock atom
  return descriptor.get.call({ atom }) as AtomRenderer[K];
}

function mockAtom(
  label: CoreAtomLabel,
  properties: Atom['properties'] = {},
): Pick<Atom, 'label' | 'properties'> {
  return { label, properties };
}

describe('AtomRenderer.labelText', () => {
  it('returns the element label for a regular atom', () => {
    expect(callGetter('labelText', mockAtom(AtomLabel.C))).toBe('C');
  });

  it('returns the alias when the atom has an alias', () => {
    expect(
      callGetter('labelText', mockAtom(AtomLabel.C, { alias: 'MyAlias' })),
    ).toBe('MyAlias');
  });

  it('returns bracket notation for an atom-list atom', () => {
    // Elements: C=6, N=7, O=8
    const atomList = new AtomList({ notList: false, ids: [6, 7, 8] });
    expect(
      callGetter('labelText', mockAtom('L#' as GenericAtomLabel, { atomList })),
    ).toBe('[C,N,O]');
  });

  it('returns negated bracket notation for a not-list atom', () => {
    const atomList = new AtomList({ notList: true, ids: [6, 7, 8] });
    expect(
      callGetter('labelText', mockAtom('L#' as GenericAtomLabel, { atomList })),
    ).toBe('![C,N,O]');
  });

  it('returns the generic label string for a generic atom', () => {
    expect(callGetter('labelText', mockAtom('Q' as GenericAtomLabel))).toBe(
      'Q',
    );
  });

  it('returns the R-group label for a single-R-group placeholder atom', () => {
    expect(
      callGetter(
        'labelText',
        mockAtom('R#' as GenericAtomLabel, { rglabel: 1 }),
      ),
    ).toBe('R1');
  });

  it('returns the concatenated R-group label for a multi-R-group placeholder atom', () => {
    // bit 0 (R1) and bit 3 (R4) set: 1 | 8 = 9
    expect(
      callGetter(
        'labelText',
        mockAtom('R#' as GenericAtomLabel, { rglabel: 9 }),
      ),
    ).toBe('R1R4');
  });

  it('prefers alias over rglabel', () => {
    expect(
      callGetter(
        'labelText',
        mockAtom('R#' as GenericAtomLabel, { rglabel: 1, alias: 'MyAlias' }),
      ),
    ).toBe('MyAlias');
  });
});

describe('AtomRenderer.isGenericLabel', () => {
  it('returns false for a regular element atom', () => {
    expect(callGetter('isGenericLabel', mockAtom(AtomLabel.C))).toBe(false);
  });

  it('returns true for all 8 atom generic labels', () => {
    const genericLabels: GenericAtomLabel[] = [
      'A',
      'AH',
      'Q',
      'QH',
      'M',
      'MH',
      'X',
      'XH',
    ];
    for (const label of genericLabels) {
      expect(callGetter('isGenericLabel', mockAtom(label))).toBe(true);
    }
  });

  it('returns false for atom-list marker label', () => {
    expect(
      callGetter('isGenericLabel', mockAtom('L#' as GenericAtomLabel)),
    ).toBe(false);
  });
});

describe('AtomRenderer CIP label bond clearance', () => {
  it('detects a bond crossing the label rectangle', () => {
    const overlaps = doesCIPLabelOverlapBond(new Vec2(0, 0), 10, 10, [
      { start: new Vec2(-20, 0), end: new Vec2(20, 0) },
    ]);

    expect(overlaps).toBe(true);
  });

  it('detects a bond contained inside the label rectangle', () => {
    const overlaps = doesCIPLabelOverlapBond(new Vec2(0, 0), 10, 10, [
      { start: new Vec2(-2, -2), end: new Vec2(2, 2) },
    ]);

    expect(overlaps).toBe(true);
  });

  it('treats the configured padding as part of the label collision area', () => {
    const overlaps = doesCIPLabelOverlapBond(new Vec2(0, 0), 10, 10, [
      { start: new Vec2(-20, 6), end: new Vec2(20, 6) },
    ]);

    expect(overlaps).toBe(true);
  });

  it('allows a bond with sufficient clearance from the label', () => {
    const overlaps = doesCIPLabelOverlapBond(new Vec2(0, 0), 10, 10, [
      { start: new Vec2(-20, 10), end: new Vec2(20, 10) },
    ]);

    expect(overlaps).toBe(false);
  });
});

describe('AtomRenderer.isLabelVisible', () => {
  const getIsLabelVisible = (atom: object, neighborCount: number) => {
    const halfEdges = Array.from({ length: neighborCount }, (_, index) => ({
      direction: { x: Math.cos(index), y: Math.sin(index) },
    }));
    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { atomsToHalfEdges: new Map([[atom, halfEdges]]) },
    });
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'isLabelVisible',
    );
    if (!descriptor?.get) {
      throw new Error('No getter found for isLabelVisible');
    }
    return descriptor.get.call({
      atom,
      isAtomTerminal: neighborCount <= 1,
    });
  };

  const plainCarbon = {
    label: AtomLabel.C,
    hasCharge: false,
    hasRadical: false,
    hasAlias: false,
    hasExplicitValence: false,
    hasExplicitIsotope: false,
  };

  it('hides the label of a carbon with several bonds and a good valence', () => {
    expect(getIsLabelVisible({ ...plainCarbon, hasBadValence: false }, 3)).toBe(
      false,
    );
  });

  it('shows the label of a carbon with a bad valence', () => {
    expect(getIsLabelVisible({ ...plainCarbon, hasBadValence: true }, 6)).toBe(
      true,
    );
  });

  it('hides the label of a terminal carbon that owns an R-group attachment point, matching micro mode', () => {
    // Micro mode's `isLabelVisible` (reatom.ts) never labels a plain carbon
    // that owns an R-group attachment point, regardless of degree - the
    // attachment-point stub itself marks the site.
    const atom = { ...plainCarbon, hasBadValence: false };
    const halfEdges = [{ direction: { x: 1, y: 0 } }];

    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { atomsToHalfEdges: new Map([[atom, halfEdges]]) },
    });

    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'isLabelVisible',
    );
    if (!descriptor?.get) {
      throw new Error('No getter found for isLabelVisible');
    }

    expect(
      descriptor.get.call({
        atom,
        isAtomTerminal: true,
        hasRGroupAttachmentPoint: true,
      }),
    ).toBe(false);
  });
});

describe('AtomRenderer.hasRGroupAttachmentPoint', () => {
  // Reads `Atom.rgroupAttachmentPoint` directly - a back-reference
  // `DrawingEntitiesManager` keeps in sync - rather than asking the editor
  // singleton to search `drawingEntitiesManager.rgroupAttachmentPoints` for
  // a match, so no `provideEditorInstance` mock is needed here.
  const getHasRGroupAttachmentPoint = (atom: Partial<Atom>) => {
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'hasRGroupAttachmentPoint',
    );
    if (!descriptor?.get) {
      throw new Error('No getter found for hasRGroupAttachmentPoint');
    }

    return descriptor.get.call({ atom });
  };

  it('is true when the atom owns an R-group attachment point', () => {
    expect(
      getHasRGroupAttachmentPoint({
        rgroupAttachmentPoint: {} as Atom['rgroupAttachmentPoint'],
      }),
    ).toBe(true);
  });

  it('is false when the atom owns no R-group attachment point', () => {
    expect(getHasRGroupAttachmentPoint({})).toBe(false);
  });
});
