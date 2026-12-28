import { isRGroupAttachmentPointNumberingRequired } from '../rGroupAttachmentPointNumbering';

describe('isRGroupAttachmentPointNumberingRequired', () => {
  it('returns false when there are no R-group attachment points at all', () => {
    expect(isRGroupAttachmentPointNumberingRequired([], () => true)).toBe(
      false,
    );
  });

  it('returns false when no secondary R-group attachment point exists anywhere', () => {
    const attachmentPoints = ['primary', 'primary', 'primary'];

    expect(
      isRGroupAttachmentPointNumberingRequired(
        attachmentPoints,
        (type) => type === 'secondary',
      ),
    ).toBe(false);
  });

  it('returns true as soon as a secondary R-group attachment point exists anywhere', () => {
    const attachmentPoints = ['primary', 'secondary', 'primary'];

    expect(
      isRGroupAttachmentPointNumberingRequired(
        attachmentPoints,
        (type) => type === 'secondary',
      ),
    ).toBe(true);
  });
});
