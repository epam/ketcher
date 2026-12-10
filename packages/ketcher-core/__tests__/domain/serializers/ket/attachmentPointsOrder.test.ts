import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const superatomWithTwoAttachmentPoints = JSON.stringify({
  root: { nodes: [{ $ref: 'mol0' }] },
  mol0: {
    type: 'molecule',
    atoms: [
      { label: 'C', location: [0, 0, 0] },
      { label: 'C', location: [1, 0, 0] },
      { label: 'C', location: [2, 0, 0] },
      { label: 'H', location: [0, 1, 0] },
    ],
    bonds: [
      { type: 1, atoms: [0, 1] },
      { type: 1, atoms: [1, 2] },
      { type: 1, atoms: [0, 3] },
    ],
    sgroups: [
      {
        type: 'SUP',
        atoms: [0, 1, 2, 3],
        name: 'X',
        expanded: true,
        attachmentPoints: [
          { attachmentAtom: 0, leavingAtom: 3, attachmentId: '1' },
          { attachmentAtom: 2, attachmentId: '2' },
        ],
      },
    ],
  },
});

const attachmentPoints = (serializer: KetSerializer) =>
  JSON.parse(
    serializer.serialize(
      new KetSerializer().deserialize(superatomWithTwoAttachmentPoints),
    ),
  ).mol0.sgroups[0].attachmentPoints;

describe('order of S-group attachment points in KET', () => {
  it('keeps the order of the structure by default', () => {
    expect(attachmentPoints(new KetSerializer())).toEqual([
      { attachmentAtom: 0, leavingAtom: 3, attachmentId: '1' },
      { attachmentAtom: 2, attachmentId: '2' },
    ]);
  });

  it('writes the points without a leaving atom first when asked to', () => {
    const serializer = new KetSerializer({
      attachmentPointsWithoutLeavingAtomFirst: true,
    });

    expect(attachmentPoints(serializer)).toEqual([
      { attachmentAtom: 2, attachmentId: '2' },
      { attachmentAtom: 0, leavingAtom: 3, attachmentId: '1' },
    ]);
  });
});
