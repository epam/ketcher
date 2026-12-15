import { BaseOperation } from 'application/editor/operations/BaseOperation';
import {
  allocateAttachmentPointId,
  getAttachmentPointNames,
  type AttachmentPointId,
  type MonomerCreationState,
  type ReStruct,
} from 'application/render';
import { OperationType } from 'application/editor/operations/OperationType';
import { assert } from 'utilities';
import { getNextFreeAttachmentPoint } from 'domain/helpers';
import { RemoveAttachmentPointOperation } from './RemoveAttachmentPointOperation';

export class AssignLeavingGroupAtomOperation extends BaseOperation {
  private attachmentPointId: AttachmentPointId | undefined;
  private potentialLeavingAtoms: Set<number> = new Set();

  constructor(
    private readonly monomerCreationState: MonomerCreationState,
    private readonly atomId: number,
  ) {
    super(OperationType.MONOMER_CREATION_ASSIGN_LGA);
  }

  execute(restruct: ReStruct) {
    assert(this.monomerCreationState);

    const {
      assignedAttachmentPoints,
      potentialAttachmentPoints,
      connectionAttachmentPoints,
      attachmentPointIdGenerator,
    } = this.monomerCreationState;

    let atomPairForLeavingGroup: [number, number] | undefined;
    for (const attachmentPointAtoms of potentialAttachmentPoints.entries()) {
      const [attachmentAtomId, leavingAtomIds] = attachmentPointAtoms;
      if (leavingAtomIds.has(this.atomId)) {
        atomPairForLeavingGroup = [attachmentAtomId, this.atomId];
        break;
      }
    }

    if (!atomPairForLeavingGroup) {
      return;
    }

    const [attachmentAtomId, leavingAtomId] = atomPairForLeavingGroup;

    const occupiedAttachmentPointNames = new Set([
      ...getAttachmentPointNames(assignedAttachmentPoints),
      ...(connectionAttachmentPoints?.keys() ?? []),
    ]);
    const attachmentPointName = getNextFreeAttachmentPoint([
      ...occupiedAttachmentPointNames,
    ]);
    this.attachmentPointId ??= allocateAttachmentPointId(
      attachmentPointIdGenerator,
    );

    assignedAttachmentPoints.set(this.attachmentPointId, {
      name: attachmentPointName,
      attachmentAtomId,
      leavingAtomId,
    });

    const potentialAttachmentAtoms =
      potentialAttachmentPoints.get(attachmentAtomId);
    assert(potentialAttachmentAtoms);

    this.potentialLeavingAtoms = potentialAttachmentAtoms;
    potentialAttachmentPoints.delete(attachmentAtomId);

    BaseOperation.invalidateAtom(restruct, leavingAtomId);
    BaseOperation.invalidateAtom(restruct, attachmentAtomId);
  }

  invert() {
    assert(this.attachmentPointId !== undefined);

    return new RemoveAttachmentPointOperation(
      this.monomerCreationState,
      this.attachmentPointId,
      this.potentialLeavingAtoms,
    );
  }
}
