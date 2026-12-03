import type { BaseRenderer } from 'application/render';
import type { RGroupRenderer } from 'application/render/renderers/RGroupRenderer';
import { DrawingEntity } from 'domain/entities/DrawingEntity';
import type { RGroup } from 'domain/entities/rgroup';
import type { Atom } from 'domain/entities/CoreAtom';
import { Vec2 } from 'domain/entities/vec2';

/**
 * A macromolecules-canvas overlay for a micromolecule R-group definition
 * (brackets, "Rn=" label, occurrence, RestH, and logic condition). Wraps the
 * same micro `RGroup` object the converter read from `Struct.rgroups` -
 * following the `SGroupDrawingEntity` precedent of wrapping the micro domain
 * object by reference rather than duplicating its fields - plus the macro
 * atoms (across however many Chem-wrapper monomers they ended up in) that
 * belong to the R-group's fragment(s).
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

  constructor(
    /** The R-group number (the key under which `rgroup` is stored in
     * `Struct.rgroups`) - `rgroup.index` is not reliably populated by the
     * parsers, so micro mode's own `ReRGroup` looks this up via
     * `rgroups.keyOf(this)` rather than reading `rgroup.index` too. */
    public readonly rgroupNumber: number,
    public readonly rgroup: RGroup,
    public memberAtoms: Atom[],
  ) {
    super(RGroupDrawingEntity.getCenter(memberAtoms));
  }

  public get center(): Vec2 {
    return RGroupDrawingEntity.getCenter(this.memberAtoms);
  }

  // Macro-side alias for the wrapped micro `RGroup.resth` flag ("rest
  // hydrogen", shown as "(RestH)" in the logic text) - `resth` itself is
  // kept as-is on `RGroup`/`RGroupAttributes` since it is shared with the
  // MOL/KET serializers and the micro-mode RGroupLogic UI; this macro-only
  // accessor just gives the macro code introduced for this feature a more
  // descriptive name to read/write through.
  public get hasRestHydrogen(): boolean {
    return this.rgroup.resth;
  }

  public set hasRestHydrogen(value: boolean) {
    this.rgroup.resth = value;
  }

  public setRenderer(renderer: RGroupRenderer): void {
    super.setBaseRenderer(renderer as BaseRenderer);
    this.renderer = renderer;
  }
}
