import { fireEvent, render, screen } from '@testing-library/react';
import type { PolymerChain } from 'ketcher-core';
import PolymerValues from './PolymerValues';

const chain: PolymerChain = {
  units: [
    { sgroupId: 0, label: 'n', within: [], formula: 'C2 H4 O', weight: 44 },
  ],
  ends: { formula: 'C2 H6 O', weight: 46 },
  isOpen: false,
  isUnknown: false,
};
const getValue = (testId: string) =>
  screen.getByTestId<HTMLInputElement>(testId).value;
const type = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });

describe('PolymerValues', () => {
  it('gives the weight for a number of units, and the other way around', () => {
    render(<PolymerValues chains={[chain]} decimalPlaces={1} />);
    expect(screen.getByTestId('end-groups').textContent).toBe('C2 H6 O, 46.0');
    expect(getValue('chain-weight')).toBe('486.0');
    type('unit-count', '45');
    expect(getValue('chain-weight')).toBe('2026.0');
    type('chain-weight', '4446');
    expect(getValue('unit-count')).toBe('100');
    expect(getValue('chain-weight')).toBe('4446');
    // Less than the end groups
    type('chain-weight', '4');
    expect(getValue('unit-count')).toBe('');
    type('unit-count', '-3');
    expect(getValue('chain-weight')).toBe('46.0');
  });

  it('starts with the number that is drawn', () => {
    const units = [{ ...chain.units[0], label: '20' }];
    render(<PolymerValues chains={[{ ...chain, units }]} decimalPlaces={0} />);
    expect(getValue('chain-weight')).toBe('926');
  });
});
