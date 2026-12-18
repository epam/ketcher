import { vi } from 'vitest';
import { FormatterFactory } from 'application/formatters/formatterFactory';
import { MOLFILE_V2000_ATOM_BOND_LIMIT } from 'application/formatters/constants';
import { SupportedFormat } from 'application/formatters/structFormatter.types';
import { getStructure } from 'application/getStructure';
import { ketcherProvider } from 'application/ketcherProvider';
import { Atom, Struct, Vec2 } from 'domain/entities';
import type { StructService } from 'domain/services';

function createStruct(atomCount: number): Struct {
  const struct = new Struct();

  for (let i = 0; i < atomCount; i++) {
    struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(i, 0) }));
  }

  return struct;
}

describe('getStructure: MDL Molfile V2000 size handling', () => {
  beforeEach(() => {
    vi.spyOn(ketcherProvider, 'getKetcher').mockReturnValue({
      editor: { serverSettings: {} },
    } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /*
   * Guards the wiring: getStructure must hand the structure to the factory,
   * otherwise oversized structures are written as V2000 again
   * (https://github.com/epam/ketcher/issues/6142).
   */
  it('saves an oversized structure through the server in auto mode', async () => {
    const convert = vi.fn().mockResolvedValue({ struct: 'SERVER-OUTPUT' });
    const factory = new FormatterFactory({
      convert,
      layout: vi.fn(),
    } as unknown as StructService);

    const result = await getStructure(
      'ketcher-id',
      factory,
      createStruct(MOLFILE_V2000_ATOM_BOND_LIMIT + 1),
      SupportedFormat.mol,
    );

    expect(result).toBe('SERVER-OUTPUT');
    expect(convert.mock.calls[0][1]).toMatchObject({
      'molfile-saving-mode': 'auto',
    });
  });

  it('saves a structure within the limit as V2000 through the server', async () => {
    const convert = vi.fn().mockResolvedValue({ struct: 'SERVER-OUTPUT' });
    const factory = new FormatterFactory({
      convert,
      layout: vi.fn(),
    } as unknown as StructService);

    const result = await getStructure(
      'ketcher-id',
      factory,
      createStruct(2),
      SupportedFormat.mol,
    );

    expect(result).toBe('SERVER-OUTPUT');
    expect(convert).toHaveBeenCalledTimes(1);
    expect(convert.mock.calls[0][1]).toMatchObject({
      'molfile-saving-mode': '2000',
    });
  });
});
