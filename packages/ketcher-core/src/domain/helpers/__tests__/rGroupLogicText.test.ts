import { getRGroupLogicText } from '../rGroupLogicText';

describe('getRGroupLogicText', () => {
  it('formats occurrence-only text with the default ">0" range', () => {
    expect(getRGroupLogicText(1, { range: '', resth: false, ifthen: 0 })).toBe(
      'R1>0',
    );
  });

  it('formats an explicit range without an operator by prefixing "="', () => {
    expect(
      getRGroupLogicText(1, { range: '1,3-7', resth: false, ifthen: 0 }),
    ).toBe('R1=1,3-7');
  });

  it('keeps an explicit range operator as-is', () => {
    expect(
      getRGroupLogicText(1, { range: '>2', resth: false, ifthen: 0 }),
    ).toBe('R1>2');
  });

  it('appends " (RestH)" when resth is set', () => {
    expect(getRGroupLogicText(1, { range: '', resth: true, ifthen: 0 })).toBe(
      'R1>0 (RestH)',
    );
  });

  it('formats an "IF...THEN" logic condition referencing another R-group', () => {
    expect(getRGroupLogicText(1, { range: '', resth: false, ifthen: 2 })).toBe(
      'IF R1>0\nTHEN R2',
    );
  });
});
