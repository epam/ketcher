import { Elements } from 'domain/constants';
import { getMolecules } from 'domain/helpers/getMolecules';
import type { Atom } from './atom';
import { SGroup } from './sgroup';
import type { Struct } from './struct';

/**
 * What a polymer chain weighs: its end groups, and its units n times.
 * Indigo does not calculate this: it refuses structures with repeating units.
 */

export interface PolymerPart {
  formula: string;
  weight: number;
}

export interface PolymerUnit extends PolymerPart {
  sgroupId: number;
  // The n by its bracket
  label: string;
  // The units this one is in, by their place in the list of the chain
  within: number[];
}

export interface PolymerChain {
  units: PolymerUnit[];
  ends: PolymerPart;
  // It has ends that are not said to be anything: `*`, which weigh nothing
  isOpen: boolean;
  // It has atoms without a weight, such as R-groups and query atoms
  isUnknown: boolean;
}

const ISOTOPE_MASSES: Record<string, number> = {
  H2: 2.014102,
  H3: 3.016049,
  C13: 13.003355,
};

function getMass({ label, isotope }: Atom): number | null {
  const element = Elements.get(label);
  if (!element) {
    return null;
  }
  // A mass number is within a tenth of the mass, which is well below what is
  // known of the weight of any polymer.
  return isotope
    ? (ISOTOPE_MASSES[`${label}${isotope}`] ?? isotope)
    : element.mass;
}

/** Collects atoms, and gives their formula: carbon, hydrogen, the alphabet. */
class PartBuilder {
  private readonly counts = new Map<string, number>();
  private weight = 0;

  add(label: string, mass: number, count = 1) {
    if (count > 0) {
      this.counts.set(label, (this.counts.get(label) ?? 0) + count);
      this.weight += mass * count;
    }
  }

  build(): PolymerPart {
    const hasCarbon = this.counts.has('C');
    const getRank = (label: string) => {
      if (label === 'C') return 0;
      return label === 'H' && hasCarbon ? 1 : 2;
    };
    const formula = [...this.counts]
      .sort(
        ([a], [b]) => getRank(a) - getRank(b) || (a < b ? -1 : Number(a > b)),
      )
      .map(([label, count]) => (count === 1 ? label : `${label}${count}`))
      .join(' ');
    return { formula, weight: this.weight };
  }
}

function getChain(struct: Struct, molecule: number[]): PolymerChain | null {
  const groups = [...struct.sgroups.values()]
    .filter(
      ({ type, atoms }) =>
        type === SGroup.TYPES.SRU &&
        atoms.some((atomId) => molecule.includes(atomId)),
    )
    // An outer unit comes before those inside of it, otherwise as drawn.
    .sort((a, b) => b.atoms.length - a.atoms.length || a.id - b.id);
  if (groups.length === 0) {
    return null;
  }

  const ends = new PartBuilder();
  const parts = groups.map(() => new PartBuilder());
  let isOpen = false;
  let isUnknown = false;

  molecule.forEach((atomId) => {
    const atom = struct.atoms.get(atomId);
    if (!atom) {
      return;
    }
    if (atom.label === '*') {
      isOpen = true;
      return;
    }
    const mass = getMass(atom);
    if (mass === null) {
      isUnknown = true;
      return;
    }
    const innermost = groups.findLastIndex(({ atoms }) =>
      atoms.includes(atomId),
    );
    const part = parts[innermost] ?? ends;
    part.add(atom.label, mass);
    part.add('H', Elements.get('H')?.mass ?? 0, atom.implicitH);
  });

  const units = groups.map((group, index) => ({
    ...parts[index].build(),
    sgroupId: group.id,
    label: group.data.subscript || 'n',
    within: groups.flatMap((other, otherIndex) =>
      otherIndex < index &&
      group.atoms.every((atomId) => other.atoms.includes(atomId))
        ? [otherIndex]
        : [],
    ),
  }));

  return { units, ends: ends.build(), isOpen, isUnknown };
}

/**
 * The molecules that have repeating units. Of a selection these are the whole
 * chains it is in, as a part of one is not a polymer.
 */
export function getPolymerChains(
  struct: Struct,
  selectedAtomIds: Iterable<number> = struct.atoms.keys(),
): PolymerChain[] {
  const hasUnits = [...struct.sgroups.values()].some(
    ({ type }) => type === SGroup.TYPES.SRU,
  );
  if (!hasUnits) {
    return [];
  }

  const copyIds = new Map<number, number>();
  const copy = struct.clone(null, null, false, copyIds);
  // Those of atoms in collapsed groups may not have been calculated.
  copy.setImplicitHydrogen(undefined, true);
  const selected = new Set(
    [...selectedAtomIds].map((atomId) => copyIds.get(atomId)),
  );
  // Ions in the brackets with a chain belong to it.
  return getMolecules(copy, ({ type }) => type === SGroup.TYPES.SRU).flatMap(
    (molecule) => {
      const isSelected = molecule.some((atomId) => selected.has(atomId));
      const chain = isSelected ? getChain(copy, molecule) : null;
      return chain ? [chain] : [];
    },
  );
}

/** The weight of a chain with so many of each unit. */
export function getChainWeight(
  { units, ends }: PolymerChain,
  counts: number[],
): number {
  return units.reduce(
    (sum, { weight, within }, index) =>
      sum +
      within.reduce(
        (product, outer) => product * counts[outer],
        weight * counts[index],
      ),
    ends.weight,
  );
}

/** How many units give this weight, for a chain with one kind of unit. */
export function getUnitCount(
  { units, ends }: PolymerChain,
  weight: number,
): number | null {
  if (units.length !== 1) {
    return null;
  }
  const count = (weight - ends.weight) / units[0].weight;
  return Number.isFinite(count) && count > 0 ? count : null;
}
