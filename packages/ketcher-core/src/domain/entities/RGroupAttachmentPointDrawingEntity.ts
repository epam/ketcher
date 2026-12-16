import type { BaseRenderer } from 'application/render';
import type { RGroupAttachmentPointRenderer } from 'application/render/renderers/RGroupAttachmentPointRenderer';
import { DrawingEntity } from 'domain/entities/DrawingEntity';
import type { RGroupAttachmentPointType } from 'domain/entities/rgroupAttachmentPoint';
import type { Atom } from 'domain/entities/CoreAtom';

/**
 * A macromolecules-canvas overlay for a micromolecule R-group attachment
 * point (the connection site where an R-group definition's fragment attaches
 * to the rest of the structure). Tied to the already-converted macro atom it
 * is attached to - its position is entirely derived from that atom, the same
 * way `RGroupDrawingEntity`'s bracket is derived from its member atoms.
 */
export class RGroupAttachmentPointDrawingEntity extends DrawingEntity {
  public renderer?: RGroupAttachmentPointRenderer;

  constructor(
    public readonly atom: Atom,
    public readonly type: RGroupAttachmentPointType,
  ) {
    super(atom.position);
  }

  public get center() {
    return this.atom.position;
  }

  public setRenderer(renderer: RGroupAttachmentPointRenderer): void {
    super.setBaseRenderer(renderer as BaseRenderer);
    this.renderer = renderer;
  }
}
