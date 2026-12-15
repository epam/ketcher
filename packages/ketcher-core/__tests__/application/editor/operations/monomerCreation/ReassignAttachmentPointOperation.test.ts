import { ReassignAttachmentPointOperation } from 'application/editor/operations/monomerCreation/ReassignAttachmentPointOperation';
import { RemoveAttachmentPointOperation } from 'application/editor/operations/monomerCreation/RemoveAttachmentPointOperation';
import type {
  AttachmentPointId,
  MonomerCreationState,
  ReStruct,
} from 'application/render';
import { AttachmentPointName } from 'domain/types';

const R1_ID: AttachmentPointId = 0;
const R2_ID: AttachmentPointId = 1;

const createState = () =>
  ({
    assignedAttachmentPoints: new Map([
      [
        R1_ID,
        {
          name: AttachmentPointName.R1,
          attachmentAtomId: 1,
          leavingAtomId: 11,
        },
      ],
      [
        R2_ID,
        {
          name: AttachmentPointName.R2,
          attachmentAtomId: 2,
          leavingAtomId: 12,
        },
      ],
    ]),
    attachmentPointIdGenerator: { next: 2 },
    potentialAttachmentPoints: new Map(),
    problematicAttachmentPoints: new Set(),
  }) as NonNullable<MonomerCreationState>;

const getNames = (state: NonNullable<MonomerCreationState>) =>
  [...state.assignedAttachmentPoints.entries()].map(([id, { name }]) => [
    id,
    name,
  ]);

describe('monomer creation attachment point rename (#8243)', () => {
  // No atoms in restruct, so atom invalidation is skipped
  const restruct = {
    atoms: new Map(),
    getBondEndpoint: () => undefined,
  } as unknown as ReStruct;

  it('allows a name that is already in use and does not swap the points', () => {
    const state = createState();

    new ReassignAttachmentPointOperation(
      state,
      R2_ID,
      AttachmentPointName.R1,
    ).perform(restruct);

    expect(getNames(state)).toEqual([
      [R1_ID, AttachmentPointName.R1],
      [R2_ID, AttachmentPointName.R1],
    ]);
    // Atoms stay with their points
    expect(state.assignedAttachmentPoints.get(R1_ID)).toMatchObject({
      attachmentAtomId: 1,
      leavingAtomId: 11,
    });
    expect(state.assignedAttachmentPoints.get(R2_ID)).toMatchObject({
      attachmentAtomId: 2,
      leavingAtomId: 12,
    });
  });

  it('undoes and redoes a rename through invert', () => {
    const state = createState();

    const undo = new ReassignAttachmentPointOperation(
      state,
      R2_ID,
      AttachmentPointName.R1,
    ).perform(restruct);

    const redo = undo.perform(restruct);
    expect(getNames(state)).toEqual([
      [R1_ID, AttachmentPointName.R1],
      [R2_ID, AttachmentPointName.R2],
    ]);

    redo.perform(restruct);
    expect(getNames(state)).toEqual([
      [R1_ID, AttachmentPointName.R1],
      [R2_ID, AttachmentPointName.R1],
    ]);
  });

  it('is a dummy when the name does not change', () => {
    const state = createState();

    expect(
      new ReassignAttachmentPointOperation(
        state,
        R1_ID,
        AttachmentPointName.R1,
      ).isDummy(),
    ).toBe(true);
  });

  it('forgets the problematic mark of a renamed point', () => {
    const state = createState();
    state.problematicAttachmentPoints.add(R2_ID);

    new ReassignAttachmentPointOperation(
      state,
      R2_ID,
      AttachmentPointName.R3,
    ).perform(restruct);

    expect(state.problematicAttachmentPoints.has(R2_ID)).toBe(false);
  });
});

describe('monomer creation attachment point removal undo (#8243)', () => {
  const restruct = {
    atoms: new Map(),
    getBondEndpoint: () => undefined,
  } as unknown as ReStruct;

  it('restores the removed point with the same id and name', () => {
    const state = createState();
    // The name differs from the position: a re-created point would be R2
    state.assignedAttachmentPoints.get(R1_ID)!.name = AttachmentPointName.R5;

    const undo = new RemoveAttachmentPointOperation(state, R1_ID).perform(
      restruct,
    );
    expect(state.assignedAttachmentPoints.has(R1_ID)).toBe(false);

    undo.perform(restruct);

    expect(state.assignedAttachmentPoints.get(R1_ID)).toEqual({
      name: AttachmentPointName.R5,
      attachmentAtomId: 1,
      leavingAtomId: 11,
    });
    expect(state.attachmentPointIdGenerator.next).toBe(2);
  });

  it('keeps an earlier rename valid when a removal is undone', () => {
    const state = createState();

    const undoRename = new ReassignAttachmentPointOperation(
      state,
      R2_ID,
      AttachmentPointName.R1,
    ).perform(restruct);
    const undoRemove = new RemoveAttachmentPointOperation(state, R2_ID).perform(
      restruct,
    );

    // History order: the removal is undone first, then the rename
    undoRemove.perform(restruct);
    expect(state.assignedAttachmentPoints.get(R2_ID)?.name).toBe(
      AttachmentPointName.R1,
    );

    undoRename.perform(restruct);
    expect(state.assignedAttachmentPoints.get(R2_ID)?.name).toBe(
      AttachmentPointName.R2,
    );
  });
});
