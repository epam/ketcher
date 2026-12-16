import { type Mock } from 'vitest';
import { RemoteStructService } from '../remoteStructService';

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
});
