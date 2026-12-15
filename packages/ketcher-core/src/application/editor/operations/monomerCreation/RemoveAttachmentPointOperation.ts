import { BaseOperation } from 'application/editor/operations/BaseOperation';
import type {
  AssignedAttachmentPoint,
  AssignedAttachmentPoints,
  AttachmentPointId,
  MonomerCreationState,
} from 'application/render';
import { OperationType } from 'application/editor/operations/OperationType';
import { assert } from 'utilities';
import type Restruct from 'application/render/restruct/restruct';

export class RemoveAttachmentPointOperation extends BaseOperation {
  private readonly attachmentPoint: AssignedAttachmentPoint;
  private readonly assignedAttachmentPoints: AssignedAttachmentPoints;

  constructor(
    private readonly monomerCreationState: MonomerCreationState,
    private readonly attachmentPointId: AttachmentPointId,
    private readonly potentialLeavingAtoms?: Set<number>,
    private readonly _assignedAttachmentPoints?: AssignedAttachmentPoints,
  ) {
    super(OperationType.MONOMER_CREATION_REMOVE_AP);

    assert(this.monomerCreationState);

    this.assignedAttachmentPoints =
      this._assignedAttachmentPoints ||
      this.monomerCreationState.assignedAttachmentPoints;
    const attachmentPoint = this.assignedAttachmentPoints.get(
      this.attachmentPointId,
    );

    assert(attachmentPoint);

    // Snapshot: the invert has to restore exactly what is removed here
    this.attachmentPoint = { ...attachmentPoint };
  }

  execute(restruct: Restruct) {
    assert(this.monomerCreationState);

    const { potentialAttachmentPoints } = this.monomerCreationState;
    const { attachmentAtomId, leavingAtomId } = this.attachmentPoint;

    this.assignedAttachmentPoints.delete(this.attachmentPointId);
    this.monomerCreationState.problematicAttachmentPoints.delete(
      this.attachmentPointId,
    );

    if (this.potentialLeavingAtoms)
      potentialAttachmentPoints.set(
        attachmentAtomId,
        this.potentialLeavingAtoms,
      );

    BaseOperation.invalidateAtom(restruct, attachmentAtomId);
    BaseOperation.invalidateAtom(restruct, leavingAtomId);
  }

  invert() {
    // Restores the point with the same id and name, so that later history
    // entries which refer to the id (e.g. a rename) stay valid
    // eslint-disable-next-line @typescript-eslint/no-use-before-define
    return new RestoreAttachmentPointOperation(
      this.monomerCreationState,
      this.attachmentPointId,
      this.attachmentPoint,
      this._assignedAttachmentPoints,
    );
  }
}

/**
 * Puts a removed attachment point back under its original id and name. It lives
 * next to RemoveAttachmentPointOperation because the two invert each other.
 */
export class RestoreAttachmentPointOperation extends BaseOperation {
  private potentialLeavingAtoms?: Set<number>;

  constructor(
    private readonly monomerCreationState: MonomerCreationState,
    private readonly attachmentPointId: AttachmentPointId,
    private readonly attachmentPoint: AssignedAttachmentPoint,
    private readonly _assignedAttachmentPoints?: AssignedAttachmentPoints,
  ) {
    super(OperationType.MONOMER_CREATION_ASSIGN_AA);
  }

  execute(restruct: Restruct) {
    assert(this.monomerCreationState);

    const { potentialAttachmentPoints } = this.monomerCreationState;
    const assignedAttachmentPoints =
      this._assignedAttachmentPoints ??
      this.monomerCreationState.assignedAttachmentPoints;
    const { attachmentAtomId, leavingAtomId } = this.attachmentPoint;

    assignedAttachmentPoints.set(this.attachmentPointId, {
      ...this.attachmentPoint,
    });
    // Kept so that undoing the restore offers these atoms again
    this.potentialLeavingAtoms =
      potentialAttachmentPoints.get(attachmentAtomId);
    potentialAttachmentPoints.delete(attachmentAtomId);

    BaseOperation.invalidateAtom(restruct, attachmentAtomId);
    BaseOperation.invalidateAtom(restruct, leavingAtomId);
  }

  invert() {
    return new RemoveAttachmentPointOperation(
      this.monomerCreationState,
      this.attachmentPointId,
      this.potentialLeavingAtoms,
      this._assignedAttachmentPoints,
    );
  }
}
