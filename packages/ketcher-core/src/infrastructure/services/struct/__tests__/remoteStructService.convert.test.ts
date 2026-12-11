import { ChemicalMimeType } from 'domain/services';
import { RemoteStructService } from '../remoteStructService';

const { fakeEditor } = vi.hoisted(() => ({
  fakeEditor: {
    ensureDefaultMonomersLibraryLoaded: vi.fn(async () => undefined),
    prepareMonomersLibraryConversion: vi.fn(),
    monomersLibraryParsedJson: { monomer: true },
  },
}));

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: () => fakeEditor,
}));

describe('RemoteStructService convert()', () => {
  const originalFetch = global.fetch;

  const convertAndGetRequestOptions = async (
    data: Parameters<RemoteStructService['convert']>[0],
  ) => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ struct: '', format: data.output_format }),
      } as Response),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const service = new RemoteStructService('http://127.0.0.1:9321/v2/', {});

    await service.convert(data);

    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    const body = JSON.parse(init.body as string);
    expect(body.input_format).toBe(data.input_format);
    return body.options;
  };

  afterEach(() => {
    global.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it('does not load or send the monomer library for KET to MOL', async () => {
    const options = await convertAndGetRequestOptions({
      struct: '{"root":{"nodes":[]}}',
      input_format: ChemicalMimeType.KET,
      output_format: ChemicalMimeType.Mol,
    });

    expect(
      fakeEditor.ensureDefaultMonomersLibraryLoaded,
    ).not.toHaveBeenCalled();
    expect(options).not.toHaveProperty('monomerLibrary');
  });

  it('sends the monomer library when writing HELM', async () => {
    const options = await convertAndGetRequestOptions({
      struct: '{"root":{"nodes":[]}}',
      input_format: ChemicalMimeType.KET,
      output_format: ChemicalMimeType.HELM,
    });

    expect(fakeEditor.ensureDefaultMonomersLibraryLoaded).toHaveBeenCalled();
    expect(options.monomerLibrary).toBe('{"monomer":true}');
  });
});
