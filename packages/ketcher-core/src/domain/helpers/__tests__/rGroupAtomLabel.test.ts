import { getRGroupAtomLabel } from '../rGroupAtomLabel';

describe('getRGroupAtomLabel', () => {
  it('returns R1 for bit 0 set', () => {
    expect(getRGroupAtomLabel(1)).toBe('R1');
  });

  it('returns R2 for bit 1 set', () => {
    expect(getRGroupAtomLabel(2)).toBe('R2');
  });

  it('returns a concatenated label when more than one bit is set', () => {
    // bit 0 (R1) and bit 3 (R4) set: 1 | 8 = 9
    expect(getRGroupAtomLabel(9)).toBe('R1R4');
  });

  it('returns an empty string when no bit is set', () => {
    expect(getRGroupAtomLabel(0)).toBe('');
  });
});
