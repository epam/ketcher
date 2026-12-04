import type { Struct } from 'domain/entities';
import {
  atomToStruct,
  bondToStruct,
  rglabelToStruct,
} from './atomBondToStruct';
import type { KetItem } from './types';

export function mergeFragmentsToStruct(
  ketItem: KetItem,
  struct: Struct,
): Struct {
  let atomsOffset = 0;
  if (ketItem.fragments) {
    ketItem.fragments.forEach((fragment) => {
      fragment.atoms?.forEach((atom) =>
        struct.atoms.add(
          atom.type === 'rg-label' ? rglabelToStruct(atom) : atomToStruct(atom),
        ),
      );
      fragment.bonds?.forEach((bond) =>
        struct.bonds.add(bondToStruct(bond, atomsOffset)),
      );
      atomsOffset += fragment.atoms?.length ?? 0;
    });
  }
  return struct;
}
