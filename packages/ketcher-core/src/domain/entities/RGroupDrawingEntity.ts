import type { BaseRenderer } from 'application/render';
import type { RGroupRenderer } from 'application/render/renderers/RGroupRenderer';
import { DrawingEntity } from 'domain/entities/DrawingEntity';
import type { RGroupAttributes } from 'domain/entities/rgroup';
import type { Atom } from 'domain/entities/CoreAtom';
import { Vec2 } from 'domain/entities/vec2';

/**
 * A macromolecules-canvas overlay for a micromolecule R-group definition
 * (brackets, "Rn=" label, occurrence, RestH, and logic condition). Its
 * occurrence/RestH/logic fields are copied from the micro `RGroup` the
 * converter read from `Struct.rgroups` - the same way `Atom.properties` is
 * mapped from the micro `Atom` it came from - rather than holding a live
 * reference to that micro domain object, plus the macro atoms (across
 * however many Chem-wrapper monomers they ended up in) that belong to the
 * R-group's fragment(s).
 *
 * There is one entity per R-group number, matching micro mode's `ReRGroup`:
 * its bracket spans the union of *all* its member atoms' positions, even
 * when the R-group has more than one fragment.
 */
export class RGroupDrawingEntity extends DrawingEntity {
  private static getCenter(memberAtoms: Atom[]): Vec2 {
    if (memberAtoms.length === 0) {
      return new Vec2();
    }

    const atomWeight = 1 / memberAtoms.length;

    return memberAtoms.reduce(
      (center, atom) => center.addScaled(atom.position, atomWeight),
      new Vec2(),
    );
  }

  public renderer?: RGroupRenderer;

  // Macro-side copies of the micro `RGroup`'s occurrence/logic fields -
  // `hasRestHydrogen` is a more descriptive name than micro mode's `resth`,
  // kept as-is on `RGroup`/`RGroupAttributes` since it is shared with the
  // MOL/KET serializers and the micro-mode RGroupLogic UI.
  public hasRestHydrogen: boolean;
  public range: string;
  public ifthen: number;

  constructor(
    /** The R-group number (the key under which the micro `RGroup` is stored
     * in `Struct.rgroups`) - `RGroup.index` is not reliably populated by the
     * parsers, so micro mode's own `ReRGroup` looks this up via
     * `rgroups.keyOf(this)` rather than reading `RGroup.index` too. */
    public readonly rgroupNumber: number,
    attributes: RGroupAttributes,
    public memberAtoms: Atom[],
  ) {
    super(RGroupDrawingEntity.getCenter(memberAtoms));
    this.hasRestHydrogen = attributes.resth ?? false;
    this.range = attributes.range ?? '';
    this.ifthen = attributes.ifthen ?? 0;
  }

  public get center(): Vec2 {
    return RGroupDrawingEntity.getCenter(this.memberAtoms);
  }

  // Plain-data snapshot of the occurrence/RestH/logic fields above, in the
  // same shape as `RGroup.getAttrs()` - used to capture/restore state across
  // undo/redo (`RGroupMergeOperation`) and to build the logic text
  // (`RGroupRenderer`) without exposing the fields' storage.
  public getAttributes(): { resth: boolean; range: string; ifthen: number } {
    return {
      resth: this.hasRestHydrogen,
      range: this.range,
      ifthen: this.ifthen,
    };
  }

  public setRenderer(renderer: RGroupRenderer): void {
    super.setBaseRenderer(renderer as BaseRenderer);
    this.renderer = renderer;
  }
}
