import { type Mock } from 'vitest';
import { RemoteStructService } from '../remoteStructService';
import * as editorSingleton from 'application/editor/editorSingleton';
import { prepareRnaPresetLibraryConversion } from 'application/editor/rnaPresetLibrary';
import type { CoreEditor } from 'application/editor/Editor';
import {
  type IKetMacromoleculesContent,
  type IKetMonomerTemplate,
  KetMonomerGroupTemplateClass,
  KetNodeType,
  KetTemplateType,
} from 'application/formatters/types/ket';
import { KetMonomerClass } from 'domain/constants/monomers';
import {
  ChemicalMimeType,
  type ConvertData,
  type ConvertResult,
} from 'domain/services';

const createPresetConversionLibrary = () => {
  const template: IKetMonomerTemplate = {
    type: KetTemplateType.MONOMER_TEMPLATE,
    id: 'owned-sugar',
    class: KetMonomerClass.Sugar,
    naturalAnalogShort: 'R',
    alias: 'R',
    aliasHELM: 'R-helm',
    aliasBILN: 'R-biln',
    aliasAxoLabs: 'R-axo',
    idtAliases: { base: 'R-idt' },
    atoms: [{ label: 'C', location: [0, 0, 0] }],
    bonds: [],
    root: { nodes: [] },
  };
  const library = {
    root: {
      nodes: [],
      connections: [],
      templates: [
        { $ref: 'monomerTemplate-owned-sugar' },
        { $ref: 'monomerGroupTemplate-version' },
      ],
    },
    'monomerTemplate-owned-sugar': template,
    'monomerGroupTemplate-version': {
      type: KetTemplateType.MONOMER_GROUP_TEMPLATE,
      class: KetMonomerGroupTemplateClass.RNA,
      id: 'version',
      name: 'Custom',
      aliasAxoLabs: 'X',
      templates: [{ $ref: 'monomerTemplate-owned-sugar' }],
    },
  } as unknown as IKetMacromoleculesContent;
  vi.spyOn(editorSingleton, 'provideEditorInstance').mockReturnValue({
    ensureDefaultMonomersLibraryLoaded: vi.fn().mockResolvedValue(undefined),
    monomersLibraryParsedJson: library,
    prepareMonomersLibraryConversion: (data: ConvertData) =>
      prepareRnaPresetLibraryConversion(
        library,
        new Set(['monomerTemplate-owned-sugar']),
        data,
      ),
  } as unknown as CoreEditor);
  return { library, template };
};

describe('RemoteStructService', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  test.each([undefined, null, { fromData: true, shared: 'data' }])(
    'merges request options with defaults when data options are %s',
    async (dataOptions) => {
      const fetchMock = vi.fn(
        (_input: RequestInfo | URL, _init?: RequestInit) =>
          Promise.resolve({
            ok: true,
            json: () => Promise.resolve({}),
          } as Response),
      );
      global.fetch = fetchMock as typeof fetch;
      const service = new RemoteStructService('http://127.0.0.1:9321/v2/', {
        shared: 'default',
        fromDefault: true,
      });
      const data = { struct: 'C', types: [], options: dataOptions };

      await service.check(data);

      const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string);
      expect(body.options).toEqual({
        ...(dataOptions ? { fromData: true } : {}),
        shared: 'default',
        fromDefault: true,
      });
    },
  );

  test('recognize() polls imago/uploads using the raw id without replacing port with placeholder', async () => {
    const calls: string[] = [];

    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push(url);

      if (url.includes('imago/uploads') && !url.includes('/imago/uploads/')) {
        // POST to uploads
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ upload_id: 'abc' }),
        } as Response);
      }

      if (url.includes('/imago/uploads/abc')) {
        // GET poll status
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              state: 'SUCCESS',
              metadata: { mol_str: 'C' },
            }),
        } as Response);
      }

      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({}),
      } as Response);
    }) as Mock;

    const service = new RemoteStructService(
      'http://127.0.0.1:9321/v2/',
      {} as unknown as ConstructorParameters<typeof RemoteStructService>[1],
    );
    const blob = new Blob(['dummy'], { type: 'image/png' });

    const result = await service.recognize(blob, '');

    expect(result).toMatchObject({ struct: 'C' });
    expect(calls.length).toBeGreaterThanOrEqual(2);
    expect(calls[1]).toBe('http://127.0.0.1:9321/v2/imago/uploads/abc');
  });

  test('convert() posts projected KET data and library for owned AxoLabs export', async () => {
    const { library, template } = createPresetConversionLibrary();
    const canonicalLibrary = JSON.stringify(library);
    const document = {
      ...library,
      root: { ...library.root, nodes: [{ $ref: 'monomer0' }] },
      monomer0: {
        type: KetNodeType.MONOMER,
        id: '0',
        alias: 'R',
        templateId: 'owned-sugar',
        position: { x: 0, y: 0 },
      },
    };
    const data = {
      struct: JSON.stringify(document),
      output_format: ChemicalMimeType.AXOLABS,
    };
    const input = { ...data };
    const response: ConvertResult = {
      struct: "5'-X-3'",
      format: ChemicalMimeType.AXOLABS,
    };
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(response),
    } as Response);
    global.fetch = fetch;
    const service = new RemoteStructService('https://indigo.example/v2/', {});

    await expect(service.convert(data)).resolves.toEqual({
      struct: "5'-X-3'",
      format: ChemicalMimeType.AXOLABS,
    });

    const [url, request] = fetch.mock.calls[0];
    const body = JSON.parse(request.body);
    const postedDocument = JSON.parse(body.struct);
    const postedLibrary = JSON.parse(body.options.monomerLibrary);
    const {
      aliasHELM: _helm,
      aliasBILN: _biln,
      aliasAxoLabs: _axo,
      idtAliases: _idt,
      ...fields
    } = template;
    expect(url).toBe('https://indigo.example/v2/indigo/convert');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(request.method).toBe('POST');
    expect(body.output_format).toBe(ChemicalMimeType.AXOLABS);
    expect(postedDocument['monomerTemplate-owned-sugar']).toEqual({
      ...fields,
      alias: 'owned-sugar',
    });
    expect(postedDocument.monomer0).toMatchObject({
      templateId: 'owned-sugar',
      alias: 'owned-sugar',
    });
    expect(postedLibrary['monomerTemplate-owned-sugar']).toEqual({
      ...fields,
      alias: 'owned-sugar',
    });
    expect(postedLibrary['monomerGroupTemplate-version']).toEqual(
      library['monomerGroupTemplate-version'],
    );
    expect(JSON.stringify(library)).toBe(canonicalLibrary);
    expect(data).toEqual(input);
  });

  test('convert() rejects malformed KET through the returned promise during owned AxoLabs export', async () => {
    createPresetConversionLibrary();
    const fetch = vi.fn();
    global.fetch = fetch;
    const service = new RemoteStructService('https://indigo.example/v2/', {});
    const onError = vi.fn();

    await service
      .convert({
        struct: '{invalid KET',
        output_format: ChemicalMimeType.AXOLABS,
      })
      .catch(onError);

    expect(onError).toHaveBeenCalledWith(expect.any(SyntaxError));
    expect(fetch).not.toHaveBeenCalled();
  });

  test('convert() restores owned aliases in a textual import response while preserving returned chemistry', async () => {
    const { library, template } = createPresetConversionLibrary();
    const canonicalLibrary = JSON.stringify(library);
    const returnedTemplate: IKetMonomerTemplate = {
      ...template,
      alias: 'owned-sugar',
      aliasHELM: 'returned-helm',
      atoms: [{ label: 'N', location: [3, 4, 0] }],
    };
    const responseDocument = {
      root: {
        nodes: [{ $ref: 'monomer0' }],
        connections: [],
        templates: [{ $ref: 'monomerTemplate-owned-sugar' }],
      },
      'monomerTemplate-owned-sugar': returnedTemplate,
      monomer0: {
        type: KetNodeType.MONOMER,
        id: '0',
        alias: 'owned-sugar',
        templateId: 'owned-sugar',
        position: { x: 3, y: 4 },
      },
    };
    const rawResponse = JSON.stringify(responseDocument);
    const response: ConvertResult = {
      struct: rawResponse,
      format: ChemicalMimeType.KET,
    };
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(response),
    } as Response);
    global.fetch = fetch;
    const service = new RemoteStructService('https://indigo.example/v2/', {});
    const data = {
      struct: 'R',
      input_format: ChemicalMimeType.SEQUENCE,
      output_format: ChemicalMimeType.KET,
    };

    const result = await service.convert(data);

    const [url, request] = fetch.mock.calls[0];
    const body = JSON.parse(request.body);
    const restored = JSON.parse(result.struct);
    expect(url).toBe('https://indigo.example/v2/indigo/convert');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(body).toMatchObject(data);
    expect(
      JSON.parse(body.options.monomerLibrary)['monomerTemplate-owned-sugar']
        .alias,
    ).toBe('owned-sugar');
    expect(restored['monomerTemplate-owned-sugar']).toEqual({
      ...returnedTemplate,
      alias: 'R',
    });
    expect(restored.monomer0).toEqual({
      ...responseDocument.monomer0,
      alias: 'R',
    });
    expect(result.format).toBe(ChemicalMimeType.KET);
    expect(JSON.stringify(library)).toBe(canonicalLibrary);
    expect(JSON.stringify(responseDocument)).toBe(rawResponse);
    expect(data.struct).toBe('R');
  });
});
