import templates from './templates';

const getShortcuts = (name: string) =>
  Object.values(templates).find(({ title }) => title === name)?.shortcut;

describe('template shortcuts', () => {
  it.each([
    ['Cyclopentane', '5'],
    ['Cyclohexane', '6'],
    ['Cycloheptane', '7'],
    ['Cyclooctane', '8'],
  ])('gives %s its size as a key of its own', (name, key) => {
    expect(getShortcuts(name)).toEqual(['t', key]);
  });

  it('leaves the other rings to the shared key', () => {
    expect(getShortcuts('Benzene')).toBe('t');
  });
});
