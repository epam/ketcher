/**
 * The canvas-wide R-group attachment point numbering rule: every R-group
 * attachment point is shown without a number unless at least one secondary
 * R-group attachment point exists anywhere on the canvas, in which case
 * every one of them (primary and secondary alike) is numbered.
 *
 * Shared by micromolecules mode's `isAttachmentPointLabelRequired`
 * (`restruct.molecule.atoms.values()`, checking `Atom.attachmentPoints`) and
 * macromolecules mode's `RGroupAttachmentPointRenderer`
 * (`DrawingEntitiesManager.rgroupAttachmentPoints.values()`, checking
 * `RGroupAttachmentPointDrawingEntity.type`) - the two pipelines hold R-group
 * attachment points in differently-shaped collections, so this is generic
 * over the item type and takes a predicate rather than reading a fixed shape.
 */
export function isRGroupAttachmentPointNumberingRequired<T>(
  attachmentPoints: Iterable<T>,
  isSecondary: (attachmentPoint: T) => boolean,
): boolean {
  for (const attachmentPoint of attachmentPoints) {
    if (isSecondary(attachmentPoint)) {
      return true;
    }
  }

  return false;
}
