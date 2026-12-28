import { Atom } from '../CoreAtom';
import { Vec2 } from '../vec2';
import type { BaseMonomer } from '../BaseMonomer';
import { AtomLabel } from 'domain/constants';
import { SettingsManager } from 'utilities';

function mockAtom(label: AtomLabel): Atom {
  return new Atom(new Vec2(0, 0), {} as BaseMonomer, 0, label);
}

describe('CoreAtom.calculateValence - biovia-2017 metal handling', () => {
  afterEach(() => {
    SettingsManager.valenceMode = 'default';
  });

  it('zeroes implicit hydrogens for an unbonded metal atom when valenceMode is biovia-2017', () => {
    SettingsManager.valenceMode = 'biovia-2017';

    const atom = mockAtom(AtomLabel.Na);

    expect(atom.calculateValence()).toEqual({
      valence: 0,
      hydrogenAmount: 0,
    });
  });

  it('uses the standard main-group valence table for the same metal atom by default', () => {
    const atom = mockAtom(AtomLabel.Na);

    expect(atom.calculateValence()).toEqual({
      valence: 1,
      hydrogenAmount: 1,
    });
  });

  it('does not apply the metal override to a non-metal atom under biovia-2017', () => {
    SettingsManager.valenceMode = 'biovia-2017';

    const atom = mockAtom(AtomLabel.C);

    expect(atom.calculateValence()).toEqual({
      valence: 4,
      hydrogenAmount: 4,
    });
  });
});
