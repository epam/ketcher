import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import type { Operation } from 'domain/entities/Operation';
import type { RGroupDrawingEntity } from 'domain/entities/RGroupDrawingEntity';
import type { Atom } from 'domain/entities/CoreAtom';
import type { RGroupAttributes } from 'domain/entities/rgroup';

export class RGroupAddOperation implements Operation {
  public rgroupDrawingEntity: RGroupDrawingEntity;
  public priority = 2;

  constructor(
    public addRGroupChangeModel: (
      rgroupDrawingEntity?: RGroupDrawingEntity,
    ) => RGroupDrawingEntity,
    public deleteRGroupChangeModel: (
      rgroupDrawingEntity: RGroupDrawingEntity,
    ) => void,
  ) {
    this.rgroupDrawingEntity = this.addRGroupChangeModel();
  }

  public execute(renderersManager: RenderersManager) {
    this.rgroupDrawingEntity = this.addRGroupChangeModel(
      this.rgroupDrawingEntity,
    );
    renderersManager.addRGroup(this.rgroupDrawingEntity);
  }

  public invert(renderersManager: RenderersManager) {
    this.deleteRGroupChangeModel(this.rgroupDrawingEntity);
    renderersManager.deleteRGroup(this.rgroupDrawingEntity);
  }
}

export class RGroupDeleteOperation implements Operation {
  public priority = 2;

  constructor(
    public rgroupDrawingEntity: RGroupDrawingEntity,
    public deleteRGroupChangeModel: (
      rgroupDrawingEntity: RGroupDrawingEntity,
    ) => void,
    public addRGroupChangeModel: (
      rgroupDrawingEntity: RGroupDrawingEntity,
    ) => RGroupDrawingEntity,
  ) {}

  public execute(renderersManager: RenderersManager) {
    this.deleteRGroupChangeModel(this.rgroupDrawingEntity);
    renderersManager.deleteRGroup(this.rgroupDrawingEntity);
  }

  public invert(renderersManager: RenderersManager) {
    this.addRGroupChangeModel(this.rgroupDrawingEntity);
    renderersManager.addRGroup(this.rgroupDrawingEntity);
  }
}

/**
 * Merges newly-converted member atoms and attributes (resth/range/ifthen)
 * from a paste into an R-group definition that already exists on the
 * macro canvas, instead of creating a second, duplicate definition for the
 * same R-group number - the macro-model equivalent of micro mode's
 * `RGroupFragment` (merge-by-number) + `fromRGroupAttributes` (overwrite).
 * Like `RGroupAddOperation`, the merge is applied eagerly in the
 * constructor (so the model reflects the paste immediately); execute()
 * re-applies the merged state for redo, and invert() restores the
 * pre-merge snapshot taken before the constructor's mutation.
 */
export class RGroupMergeOperation implements Operation {
  public priority = 2;
  private readonly previousMemberAtoms: Atom[];
  private readonly previousAttributes: RGroupAttributes;

  constructor(
    public rgroupDrawingEntity: RGroupDrawingEntity,
    private readonly addedMemberAtoms: Atom[],
    private readonly nextAttributes: RGroupAttributes,
    public setRGroupStateChangeModel: (
      rgroupDrawingEntity: RGroupDrawingEntity,
      memberAtoms: Atom[],
      attributes: RGroupAttributes,
    ) => void,
  ) {
    this.previousMemberAtoms = [...rgroupDrawingEntity.memberAtoms];
    this.previousAttributes = rgroupDrawingEntity.rgroup.getAttrs();
    this.setRGroupStateChangeModel(
      rgroupDrawingEntity,
      [...this.previousMemberAtoms, ...addedMemberAtoms],
      nextAttributes,
    );
  }

  public execute(renderersManager: RenderersManager) {
    this.setRGroupStateChangeModel(
      this.rgroupDrawingEntity,
      [...this.previousMemberAtoms, ...this.addedMemberAtoms],
      this.nextAttributes,
    );
    renderersManager.rerenderRGroups();
  }

  public invert(renderersManager: RenderersManager) {
    this.setRGroupStateChangeModel(
      this.rgroupDrawingEntity,
      this.previousMemberAtoms,
      this.previousAttributes,
    );
    renderersManager.rerenderRGroups();
  }
}
