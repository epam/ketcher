import type { BaseRenderer } from 'application/render';
import type { SGroupRenderer } from 'application/render/renderers/SGroupRenderer';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { DrawingEntity } from 'domain/entities/DrawingEntity';
import { SGroup } from 'domain/entities/sgroup';
import { Vec2 } from 'domain/entities/vec2';

export class SGroupDrawingEntity extends DrawingEntity {
  private static getCenter(sgroup: SGroup, monomer: BaseMonomer): Vec2 {
    const atoms = sgroup.atoms
      .map((atomId) => monomer.monomerItem.struct.atoms.get(atomId)?.pp)
      .filter((position): position is Vec2 => position instanceof Vec2);

    if (atoms.length === 0) {
      return monomer.position;
    }

    const atomWeight = 1 / atoms.length;

    return atoms.reduce(
      (center, position) => center.addScaled(position, atomWeight),
      new Vec2(),
    );
  }

  public renderer?: SGroupRenderer;

  constructor(
    public readonly sgroup: SGroup,
    public readonly monomer: BaseMonomer,
    public readonly sgroupIdInMicroMode: number,
  ) {
    super(SGroupDrawingEntity.getCenter(sgroup, monomer));
  }

  // Selectable data values move independently, so use their label position.
  // Other S-groups use the center of their atoms.
  // Data labels currently share this entity with their structure.
  // A separate data-label entity would separate label and structure positions.
  public get center(): Vec2 {
    if (this.isSelectableDataSGroup && this.sgroup.pp) {
      return this.sgroup.pp;
    }

    return SGroupDrawingEntity.getCenter(this.sgroup, this.monomer);
  }

  public get position(): Vec2 {
    return this.isSelectableDataSGroup ? this.center : super.position;
  }

  public get isSelectableDataSGroup(): boolean {
    return (
      this.sgroup.type === SGroup.TYPES.DAT &&
      !this.sgroup.data.attached &&
      !this.isHidden
    );
  }

  public get isHidden(): boolean {
    return this.sgroup.data.fieldName === 'MRV_IMPLICIT_H';
  }

  public moveRelative(position: Vec2): void {
    if (this.isSelectableDataSGroup) {
      // The renderer calculates the default label position. Setting it during
      // import would prevent that calculation.
      this.sgroup.pp?.add_(position);

      return;
    }

    super.moveRelative(position);
  }

  public setRenderer(renderer: SGroupRenderer): void {
    super.setBaseRenderer(renderer as BaseRenderer);
    this.renderer = renderer;
  }
}
