import { vi } from 'vitest';
import {
  isMolfileV2000LimitExceeded,
  MOLFILE_V2000_ATOM_BOND_LIMIT,
} from 'application/formatters/constants';
import { FormatterFactory } from 'application/formatters/formatterFactory';
import { SupportedFormat } from 'application/formatters/structFormatter.types';
import { Atom, Struct, Vec2 } from 'domain/entities';
import type { StructService } from 'domain/services';

function createStruct(atomCount: number): Struct {
  const struct = new Struct();

  for (let i = 0; i < atomCount; i++) {
    struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(i, 0) }));
  }

  return struct;
}

function createStructServiceMock() {
  const convert = vi.fn().mockResolvedValue({ struct: 'SERVER-OUTPUT' });

  return {
    convert,
    structService: { convert, layout: vi.fn() } as unknown as StructService,
  };
}

const EMPTY_KET = JSON.stringify({ root: { nodes: [] } });

const MOLFILE = [
  '',
  '  Ketcher',
  '',
  '  1  0  0  0  0  0            999 V2000',
  '    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0',
  'M  END',
].join('\n');

describe('isMolfileV2000LimitExceeded', () => {
  it('returns false at the V2000 limit boundary', () => {
    const struct = createStruct(MOLFILE_V2000_ATOM_BOND_LIMIT);

    expect(isMolfileV2000LimitExceeded(struct)).toBe(false);
  });

  it('returns true when the atom count exceeds the limit', () => {
    const struct = createStruct(MOLFILE_V2000_ATOM_BOND_LIMIT + 1);

    expect(isMolfileV2000LimitExceeded(struct)).toBe(true);
  });

  it('returns true when the bond count exceeds the limit', () => {
    const struct = createStruct(2);
    // emulate an oversized bond pool without building 1000 real bonds
    vi.spyOn(struct.bonds, 'size', 'get').mockReturnValue(
      MOLFILE_V2000_ATOM_BOND_LIMIT + 1,
    );

    expect(isMolfileV2000LimitExceeded(struct)).toBe(true);
  });
});

const KET_MIME = 'chemical/x-indigo-ket';
const MOLFILE_MIME = 'chemical/x-mdl-molfile';

describe('FormatterFactory: MDL Molfile V2000', () => {
  it('saves a structure within the limit as V2000 through the structure service', async () => {
    const { convert, structService } = createStructServiceMock();
    const struct = createStruct(MOLFILE_V2000_ATOM_BOND_LIMIT);

    const formatter = new FormatterFactory(structService).create(
      SupportedFormat.mol,
      {},
      struct,
    );

    await expect(formatter.getStringFromStructureAsync(struct)).resolves.toBe(
      'SERVER-OUTPUT',
    );
    expect(convert).toHaveBeenCalledTimes(1);
    expect(convert.mock.calls[0][0]).toMatchObject({
      output_format: MOLFILE_MIME,
    });
    // without it Indigo picks the version itself and may write V3000
    expect(convert.mock.calls[0][1]).toMatchObject({
      'molfile-saving-mode': '2000',
    });
  });

  it('saves an oversized structure in auto mode', async () => {
    const { convert, structService } = createStructServiceMock();
    const struct = createStruct(MOLFILE_V2000_ATOM_BOND_LIMIT + 1);

    const formatter = new FormatterFactory(structService).create(
      SupportedFormat.mol,
      {},
      struct,
    );

    await expect(formatter.getStringFromStructureAsync(struct)).resolves.toBe(
      'SERVER-OUTPUT',
    );
    // 'auto' makes Indigo upgrade the oversized structure to V3000
    expect(convert.mock.calls[0][1]).toMatchObject({
      'molfile-saving-mode': 'auto',
    });
  });

  it('loads a molfile through the structure service', async () => {
    const { convert, structService } = createStructServiceMock();
    convert.mockResolvedValue({ struct: EMPTY_KET });

    // no struct is passed when loading
    const formatter = new FormatterFactory(structService).create(
      SupportedFormat.mol,
      {},
    );
    const struct = await formatter.getStructureFromStringAsync(MOLFILE);

    expect(struct).toBeInstanceOf(Struct);
    expect(convert).toHaveBeenCalledTimes(1);
    expect(convert.mock.calls[0][0]).toEqual({
      struct: MOLFILE,
      output_format: KET_MIME,
    });
  });

  it('sends ignoreChiralFlag as an Indigo option and keeps the reader options out', async () => {
    const { convert, structService } = createStructServiceMock();
    convert.mockResolvedValue({ struct: EMPTY_KET });

    const formatter = new FormatterFactory(structService).create(
      SupportedFormat.mol,
      {
        ignoreChiralFlag: true,
        badHeaderRecover: true,
      },
    );
    await formatter.getStructureFromStringAsync(MOLFILE);

    expect(convert.mock.calls[0][1]).toEqual({
      'ignore-no-chiral-flag': true,
    });
  });
});

describe('FormatterFactory: molfile header recovery', () => {
  function createFailingService(acceptedText: string) {
    const convert = vi.fn(({ struct }: { struct: string }) =>
      struct === acceptedText
        ? Promise.resolve({ struct: EMPTY_KET })
        : Promise.reject(new Error(`rejected ${JSON.stringify(struct)}`)),
    );

    return {
      convert,
      structService: { convert, layout: vi.fn() } as unknown as StructService,
    };
  }

  function createRecoveringFormatter(structService: StructService) {
    return new FormatterFactory(structService).create(SupportedFormat.mol, {
      badHeaderRecover: true,
    });
  }

  it('asks once for a molfile that is read at the first attempt', async () => {
    const { convert, structService } = createFailingService(MOLFILE);

    await createRecoveringFormatter(structService).getStructureFromStringAsync(
      MOLFILE,
    );

    expect(convert).toHaveBeenCalledTimes(1);
  });

  it('reads a molfile with an extra line on top', async () => {
    const { convert, structService } = createFailingService(MOLFILE);

    const struct = await createRecoveringFormatter(
      structService,
    ).getStructureFromStringAsync(`\n${MOLFILE}`);

    expect(struct).toBeInstanceOf(Struct);
    expect(convert).toHaveBeenCalledTimes(2);
  });

  it('reads a molfile without its first line', async () => {
    const { convert, structService } = createFailingService(MOLFILE);
    const withoutFirstLine = MOLFILE.split('\n').slice(1).join('\n');

    const struct =
      await createRecoveringFormatter(
        structService,
      ).getStructureFromStringAsync(withoutFirstLine);

    expect(struct).toBeInstanceOf(Struct);
    expect(convert).toHaveBeenCalledTimes(3);
  });

  it('reports the error of the unchanged text when no attempt works', async () => {
    const { convert, structService } = createFailingService(MOLFILE);

    await expect(
      createRecoveringFormatter(structService).getStructureFromStringAsync(
        'not a molfile',
      ),
    ).rejects.toThrow('Convert error!\nrejected "not a molfile"');
    expect(convert).toHaveBeenCalledTimes(3);
  });

  it('does not retry unless the caller asks for it', async () => {
    const { convert, structService } = createFailingService(MOLFILE);
    const formatter = new FormatterFactory(structService).create(
      SupportedFormat.mol,
      {},
    );

    await expect(
      formatter.getStructureFromStringAsync(`\n${MOLFILE}`),
    ).rejects.toThrow('Convert error!');
    expect(convert).toHaveBeenCalledTimes(1);
  });
});
