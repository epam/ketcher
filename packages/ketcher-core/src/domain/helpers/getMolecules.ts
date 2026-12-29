import type { SGroup, Struct } from 'domain/entities';

/**
 * The atoms of each molecule. Unlike `Struct.findConnectedComponents`, this
 * takes in the atoms of monomers, and does not need the half-bonds. S-groups
 * can hold several together, such as the brackets around a salt.
 */
export function getMolecules(
  struct: Struct,
  isHoldingTogether: (sgroup: SGroup) => boolean = () => false,
): number[][] {
  const neighbors = new Map<number, number[]>();
  // A haptic bond can end at a group of atoms.
  const getAtomIds = (endId: number) =>
    struct.atoms.has(endId)
      ? [endId]
      : (struct.attachmentGroups.get(endId)?.atomIds ?? []);
  struct.bonds.forEach(({ begin, end }) => {
    const ends = [...getAtomIds(begin), ...getAtomIds(end)];
    ends.forEach((atomId) =>
      neighbors.set(atomId, [...(neighbors.get(atomId) ?? []), ...ends]),
    );
  });

  struct.sgroups.forEach((sgroup) => {
    if (!isHoldingTogether(sgroup)) return;
    const [first, ...others] = sgroup.atoms;
    others.forEach((atomId) => {
      neighbors.set(first, [...(neighbors.get(first) ?? []), atomId]);
      neighbors.set(atomId, [...(neighbors.get(atomId) ?? []), first]);
    });
  });

  const seen = new Set<number>();
  const molecules: number[][] = [];
  struct.atoms.forEach((_, start) => {
    const molecule: number[] = [];
    const queue = [start];
    for (let atom = queue.pop(); atom !== undefined; atom = queue.pop()) {
      if (seen.has(atom)) continue;
      seen.add(atom);
      molecule.push(atom);
      queue.push(...(neighbors.get(atom) ?? []));
    }
    if (molecule.length > 0) {
      molecules.push(molecule);
    }
  });
  return molecules;
}
