import { provideEditorInstance } from 'application/editor/editorSingleton';
import type { Atom } from 'domain/entities/CoreAtom';
import { Vec2 } from 'domain/entities/vec2';

// How far the attachment-point stub extends from its atom, in model units -
// shared between RGroupAttachmentPointRenderer (which draws the stub) and
// RGroupRenderer (which must leave room for it inside the brackets).
export const RGROUP_ATTACHMENT_POINT_STEM_LENGTH = 0.85;

/**
 * Points away from the atom's existing bonds, using the same
 * largest-open-sector calculation `AtomRenderer` already uses to place
 * charge/CIP/stereo labels - a generic, bond-angle-aware direction with no
 * bonds (direction (1, 0)) and exactly one bond (directly opposite it)
 * both falling out of the same formula.
 */
export function calculateRGroupAttachmentPointDirection(atom: Atom): Vec2 {
  const { neighborAngle, largestAngle } =
    provideEditorInstance().viewModel.getLargestSectorFromAtomNeighbours(atom);
  const bisectAngle = neighborAngle + largestAngle / 2;

  return new Vec2(Math.cos(bisectAngle), Math.sin(bisectAngle));
}

export function calculateRGroupAttachmentPointEndpoint(atom: Atom): Vec2 {
  return atom.position.addScaled(
    calculateRGroupAttachmentPointDirection(atom),
    RGROUP_ATTACHMENT_POINT_STEM_LENGTH,
  );
}
