import { parseStruct } from 'application/utils';
import { ServerFormatter } from 'application/formatters/serverFormatter';
import type { Ketcher } from 'application/ketcher';
import { Struct } from 'domain/entities';
import type { StructService } from 'domain/services';

// The molfile from #9905: an aromatic query on atom 2
const queryMolfile =
  '\n  -INDIGO-04292612402D\n\n  2  1  0  0  0  0  0  0  0  0999 V2000\n' +
  '    4.5369   -4.2375    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0\n' +
  '    5.4029   -3.7375    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0\n' +
  '  1  2  1  0  0  0  0\nM  MRV SMA   2 [#6;a]\nM  END\n';
const plainMolfile = queryMolfile.replace('M  MRV SMA   2 [#6;a]\n', '');

const ketcherInstance = {
  editor: { options: () => ({}) },
} as unknown as Ketcher;
const structService = {} as StructService;

describe('parseStruct (#9905)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['with query features', queryMolfile],
    ['without query features', plainMolfile],
  ])('loads a molfile %s through Indigo', async (_, molfile) => {
    const serverParse = vi
      .spyOn(ServerFormatter.prototype, 'getStructureFromStringAsync')
      .mockResolvedValue(new Struct());

    await parseStruct(molfile, structService, ketcherInstance);

    expect(serverParse).toHaveBeenCalledWith(molfile);
  });
});
