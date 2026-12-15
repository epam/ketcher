import { BaseOperation } from 'application/editor/operations/BaseOperation';
import {
  allocateAttachmentPointId,
  getAttachmentPointNames,
  type AssignedAttachmentPoints,
  type AttachmentPointId,
  type MonomerCreationState,
  type ReStruct,
} from 'application/render';
import { OperationType } from 'application/editor/operations/OperationType';
import { RemoveAttachmentPointOperation } from './RemoveAttachmentPointOperation';
import { assert } from 'utilities';
import type { AttachmentPointName } from 'domain/types';
import { getNextFreeAttachmentPoint } from 'domain/helpers';

export class AssignAttachmentAtomOperation extends BaseOperation {
  private attachmentPointName: AttachmentPointName | undefined;
  private assignedAttachmentPoints: AssignedAttachmentPoints = new Map();
  private attachmentPointId: AttachmentPointId | undefined;
  private potentialLeavingAtoms?: Set<number>;

  constructor(
    private readonly monomerCreationState: MonomerCreationState,
    private readonly attachmentAtomId: number,
    private readonly leavingAtomId: number,
    private readonly _attachmentPointName?: AttachmentPointName,
    private readonly _assignedAttachmentPoints?: AssignedAttachmentPoints,
  ) {
    super(OperationType.MONOMER_CREATION_ASSIGN_AA);
  }

  execute(restruct: ReStruct) {
    assert(this.monomerCreationState);

    const {
      potentialAttachmentPoints,
      connectionAttachmentPoints,
      attachmentPointIdGenerator,
    } = this.monomerCreationState;

    this.assignedAttachmentPoints =
      this._assignedAttachmentPoints ??
      this.monomerCreationState.assignedAttachmentPoints;

    const occupiedAttachmentPointNames = new Set([
      ...getAttachmentPointNames(this.assignedAttachmentPoints),
      ...(this._assignedAttachmentPoints
        ? []
        : (connectionAttachmentPoints?.keys() ?? [])),
    ]);

    this.attachmentPointName =
      this._attachmentPointName ??
      getNextFreeAttachmentPoint([...occupiedAttachmentPointNames]);
    // Cached so that redo of this operation keeps the identity of the point
    this.attachmentPointId ??= allocateAttachmentPointId(
      attachmentPointIdGenerator,
    );

    this.assignedAttachmentPoints.set(this.attachmentPointId, {
      name: this.attachmentPointName,
      attachmentAtomId: this.attachmentAtomId,
      leavingAtomId: this.leavingAtomId,
    });
    // Kept so that undo can offer these atoms as leaving groups again
    this.potentialLeavingAtoms = potentialAttachmentPoints.get(
      this.attachmentAtomId,
    );
    potentialAttachmentPoints.delete(this.attachmentAtomId);

    BaseOperation.invalidateAtom(restruct, this.attachmentAtomId);
    BaseOperation.invalidateAtom(restruct, this.leavingAtomId);
  }

  invert(): BaseOperation {
    assert(this.attachmentPointId !== undefined);

    return new RemoveAttachmentPointOperation(
      this.monomerCreationState,
      this.attachmentPointId,
      this.potentialLeavingAtoms,
      this.assignedAttachmentPoints,
    );
  }
}
