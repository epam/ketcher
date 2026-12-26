import { vi } from 'vitest';

import { Struct } from 'ketcher-core';
import {
  getSkippedTemplatesWarning,
  getTemplateLibrarySdf,
  type TemplateLibrarySdfItem,
} from './templateLibrarySdf';

const { mockGetStructure } = vi.hoisted(() => ({
  mockGetStructure: vi.fn(),
}));

vi.mock('ketcher-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ketcher-core')>();
  return {
    ...actual,
    getStructure: mockGetStructure,
    ketcherProvider: {
      getKetcher: () => ({ formatterFactory: {} }),
    },
  };
});

const createItem = (name: string, props = {}): TemplateLibrarySdfItem => {
  const struct = new Struct();
  struct.name = name;
  return { struct, props };
};

const molfileOf = (name: string) =>
  `\n  Ketcher\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END ${name}`;

// Converts each item by its name, failing the ones whose name is in `failing`
const convertByName = (failing: Record<string, string>) => {
  mockGetStructure.mockImplementation(
    async (_ketcherId: string, _factory: unknown, struct: Struct) => {
      if (struct.name in failing) {
        throw new Error(`Convert error!\n${failing[struct.name]}`);
      }
      return molfileOf(struct.name);
    },
  );
};

const translate = (key: string, values: Record<string, unknown> = {}) =>
  `${key}|${Object.entries(values)
    .map(([name, value]) => `${name}=${String(value)}`)
    .join(',')}`;

describe('getTemplateLibrarySdf', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns an empty file and nothing skipped for an empty library', async () => {
    await expect(getTemplateLibrarySdf('ketcher-id', [])).resolves.toEqual({
      sdf: '',
      skipped: [],
    });
    expect(mockGetStructure).not.toHaveBeenCalled();
  });

  it('writes one named record per item with its data fields', async () => {
    convertByName({});

    const { sdf, skipped } = await getTemplateLibrarySdf('ketcher-id', [
      createItem('Benzene', { group: 'Aromatics' }),
      createItem('Cyclohexane'),
    ]);

    expect(skipped).toEqual([]);
    expect(sdf).toBe(
      'Benzene' +
        molfileOf('Benzene') +
        '\n> <group>\nAromatics\n\n$$$$\n' +
        'Cyclohexane' +
        molfileOf('Cyclohexane') +
        '\n$$$$\n',
    );
  });

  it('keeps the items that convert and skips the ones that fail, with the reason', async () => {
    convertByName({
      Unresolved:
        'molfile saver: i2AmPr2 cannot be written in MDL Molfile format.',
    });

    const { sdf, skipped } = await getTemplateLibrarySdf('ketcher-id', [
      createItem('Benzene'),
      createItem('Unresolved'),
      createItem('Cyclohexane'),
    ]);

    expect(sdf).toBe(
      'Benzene' +
        molfileOf('Benzene') +
        '\n$$$$\n' +
        'Cyclohexane' +
        molfileOf('Cyclohexane') +
        '\n$$$$\n',
    );
    expect(sdf).not.toContain('Unresolved');
    expect(skipped).toEqual([
      {
        name: 'Unresolved',
        reason:
          'molfile saver: i2AmPr2 cannot be written in MDL Molfile format.',
      },
    ]);
  });

  it('returns an empty file when every item fails', async () => {
    convertByName({ First: 'first failed', Second: 'second failed' });

    const { sdf, skipped } = await getTemplateLibrarySdf('ketcher-id', [
      createItem('First'),
      createItem('Second'),
    ]);

    expect(sdf).toBe('');
    expect(skipped).toEqual([
      { name: 'First', reason: 'first failed' },
      { name: 'Second', reason: 'second failed' },
    ]);
  });

  it('names an unnamed failing item by its position', async () => {
    mockGetStructure
      .mockResolvedValueOnce(molfileOf('Benzene'))
      .mockRejectedValueOnce('not an Error');

    const { skipped } = await getTemplateLibrarySdf('ketcher-id', [
      createItem('Benzene'),
      createItem(''),
    ]);

    expect(skipped).toEqual([{ name: '#2', reason: 'not an Error' }]);
  });
});

describe('getSkippedTemplatesWarning', () => {
  it('lists the skipped items when some items were exported', () => {
    expect(
      getSkippedTemplatesWarning(
        translate,
        [{ name: 'Unresolved', reason: 'cannot be written' }],
        3,
      ),
    ).toBe(
      'toolbox.templateLibrary.exportSkipped|items=Unresolved (cannot be written)',
    );
  });

  it('says that nothing was exported when every item was skipped', () => {
    expect(
      getSkippedTemplatesWarning(
        translate,
        [
          { name: 'A', reason: 'a failed' },
          { name: 'B', reason: 'b failed' },
        ],
        2,
      ),
    ).toBe(
      'toolbox.templateLibrary.exportFailedAll|items=A (a failed); B (b failed)',
    );
  });

  it('lists the first three items and counts the rest', () => {
    const skipped = ['A', 'B', 'C', 'D', 'E'].map((name) => ({
      name,
      reason: 'failed',
    }));

    expect(getSkippedTemplatesWarning(translate, skipped, 10)).toBe(
      'toolbox.templateLibrary.exportSkipped|items=' +
        'toolbox.templateLibrary.exportSkippedMore|' +
        'items=A (failed); B (failed); C (failed),count=2',
    );
  });
});
