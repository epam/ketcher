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

/**
 * Removes a single atom from an R-group definition's member atoms - used
 * when that atom itself is deleted, so the definition's bracket (which
 * `RGroupRenderer` recomputes from `memberAtoms` on every render) stops
 * referencing a now-nonexistent atom instead of still including its
 * position and direction-vector geometry. Membership-only: unlike
 * `RGroupMergeOperation`, it never touches occurrence/RestH/logic. Lazy,
 * like the other delete-side operations here (`RGroupDeleteOperation`,
 * `RGroupAttachmentPointDeleteOperation`) - the change only takes effect
 * when `execute()` runs, since this operation is always constructed as
 * part of a larger atom-deletion `Command` the caller executes later
 * (see `DrawingEntitiesManager.detachAtomFromRGroups`), unlike
 * `RGroupAddOperation`/`RGroupMergeOperation`, whose callers need the
 * mutated entity back synchronously.
 */
export class RGroupMemberAtomRemoveOperation implements Operation {
  public priority = 2;
  private removedAtomIndex = -1;

  constructor(
    public rgroupDrawingEntity: RGroupDrawingEntity,
    public readonly atom: Atom,
    public setRGroupMemberAtomsChangeModel: (
      rgroupDrawingEntity: RGroupDrawingEntity,
      memberAtoms: Atom[],
    ) => void,
  ) {}

  public execute(renderersManager: RenderersManager) {
    this.removedAtomIndex = this.rgroupDrawingEntity.memberAtoms.indexOf(
      this.atom,
    );
    this.setRGroupMemberAtomsChangeModel(
      this.rgroupDrawingEntity,
      this.rgroupDrawingEntity.memberAtoms.filter(
        (memberAtom) => memberAtom !== this.atom,
      ),
    );
    renderersManager.rerenderRGroups();
  }

  public invert(renderersManager: RenderersManager) {
    const memberAtoms = [...this.rgroupDrawingEntity.memberAtoms];
    const insertIndex =
      this.removedAtomIndex === -1 ? memberAtoms.length : this.removedAtomIndex;
    memberAtoms.splice(insertIndex, 0, this.atom);
    this.setRGroupMemberAtomsChangeModel(this.rgroupDrawingEntity, memberAtoms);
    renderersManager.rerenderRGroups();
  }
}
