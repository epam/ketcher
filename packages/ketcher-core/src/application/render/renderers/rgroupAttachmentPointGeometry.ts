import { provideEditorInstance } from 'application/editor/editorSingleton';
import type { Atom } from 'domain/entities/CoreAtom';
import { BondType } from 'domain/entities/CoreBond';
import { Vec2 } from 'domain/entities/vec2';

// How far the attachment-point stub extends from its atom, in model units -
// shared between RGroupAttachmentPointRenderer (which draws the stub) and
// RGroupRenderer (which must leave room for it inside the brackets).
export const RGROUP_ATTACHMENT_POINT_STEM_LENGTH = 0.85;

// Matches micro mode's `getAttachmentDirectionForOnlyOneBond`
// (rergroupAttachmentPoint.ts): an atom with exactly one bond offsets from
// that bond rather than bisecting the full circle back onto it, since
// bisecting a single bond's "largest open sector" (the full 2π) always
// lands exactly opposite the bond - visually different from micro mode's
// 120°/180° offset.
const DEGREE_120_FOR_ONE_BOND = (2 * Math.PI) / 3;
const DEGREE_180_FOR_TRIPLE_BOND = Math.PI;

function newVectorFromAngle(angle: number): Vec2 {
  return new Vec2(Math.cos(angle), Math.sin(angle));
}

function calculateDirectionForOnlyOneBond(atom: Atom): Vec2 {
  const [onlyHalfEdge] =
    provideEditorInstance().viewModel.atomsToHalfEdges.get(atom) ?? [];
  const isTripleBond = onlyHalfEdge?.bond.type === BondType.Triple;

  return newVectorFromAngle(
    onlyHalfEdge.angle +
      (isTripleBond ? DEGREE_180_FOR_TRIPLE_BOND : DEGREE_120_FOR_ONE_BOND),
  );
}

/**
 * Points away from the atom's existing bonds, using the same
 * largest-open-sector calculation `AtomRenderer` already uses to place
 * charge/CIP/stereo labels - a generic, bond-angle-aware direction with no
 * bonds (direction (1, 0)), falling out of that formula. An atom with
 * exactly one bond is a special case (see
 * `calculateDirectionForOnlyOneBond`), matching micro mode.
 */
export function calculateRGroupAttachmentPointDirection(atom: Atom): Vec2 {
  const hasOnlyOneBond =
    (provideEditorInstance().viewModel.atomsToHalfEdges.get(atom)?.length ??
      0) === 1;

  if (hasOnlyOneBond) {
    return calculateDirectionForOnlyOneBond(atom);
  }

  const { neighborAngle, largestAngle } =
    provideEditorInstance().viewModel.getLargestSectorFromAtomNeighbours(atom);
  const bisectAngle = neighborAngle + largestAngle / 2;

  return newVectorFromAngle(bisectAngle);
}

export function calculateRGroupAttachmentPointEndpoint(atom: Atom): Vec2 {
  return atom.position.addScaled(
    calculateRGroupAttachmentPointDirection(atom),
    RGROUP_ATTACHMENT_POINT_STEM_LENGTH,
  );
}
