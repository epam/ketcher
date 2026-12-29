import { getNextFreeAttachmentPoint } from 'domain/helpers';
import { AttachmentPointName } from 'domain/types';

describe('getNextFreeAttachmentPoint', () => {
  it('returns R1 when nothing is used', () => {
    expect(getNextFreeAttachmentPoint([])).toBe(AttachmentPointName.R1);
  });

  it('returns the first gap', () => {
    expect(
      getNextFreeAttachmentPoint([
        AttachmentPointName.R1,
        AttachmentPointName.R3,
      ]),
    ).toBe(AttachmentPointName.R2);
  });

  it('does not return a used name when names repeat (#8243)', () => {
    expect(
      getNextFreeAttachmentPoint([
        AttachmentPointName.R1,
        AttachmentPointName.R1,
        AttachmentPointName.R2,
      ]),
    ).toBe(AttachmentPointName.R3);
  });
});
