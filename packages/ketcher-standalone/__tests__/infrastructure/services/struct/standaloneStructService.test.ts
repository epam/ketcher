import { ChemicalMimeType } from 'ketcher-core';
import { vi } from 'vitest';
import StandaloneStructService from '../../../../src/infrastructure/services/struct/standaloneStructService';
import {
  Command,
  ConvertCommandData,
  InputMessage,
} from '../../../../src/infrastructure/services/struct/indigoWorker.types';

// Lets any microtask chain that does NOT depend on a still-pending promise
// run to completion, without depending on - or deadlocking behind - that
// pending promise. `setTimeout` only fires once the whole microtask queue
// has drained, so this deterministically captures "whatever settles on its
// own settles first". Mirrors the core ordering test's own
// `flushMicrotasks` (ketcherMonomersLibraryOrdering.test.ts).
const flushMicrotasks = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 0));

function mockConvertWorker() {
  const messages: InputMessage<ConvertCommandData>[] = [];
  let reply: (message: MessageEvent) => void = () => {
    throw new Error('Worker was not initialized');
  };
  vi.stubGlobal(
    'Worker',
    class {
      set onmessage(handler: (message: MessageEvent) => void) {
        reply = handler;
      }
      postMessage(message: InputMessage<ConvertCommandData>) {
        messages.push(message);
      }
      terminate = vi.fn();
    },
  );
  return {
    messages,
    reply: (message: MessageEvent) => reply(message),
  };
}

const { fakeEditor, order } = vi.hoisted(() => {
  const order: string[] = [];

  return {
    fakeEditor: {
      ensureDefaultMonomersLibraryLoaded: vi.fn(),
      get monomersLibraryParsedJson() {
        order.push('monomer-library-read');
        return {};
      },
    },
    order,
  };
});

let resolveDefaultLoad: () => void;

vi.mock('paper', () => ({ default: {} }));

vi.mock('ketcher-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('ketcher-core')>()),
  getLabelRenderModeForIndigo: vi.fn(),
  pickStandardServerOptions: vi.fn(() => ({})),
  provideEditorInstance: vi.fn(() => fakeEditor),
}));

// Regression/guard test for the ordering fixed by #10326: the monomer library
// baked into a `convert` worker command must be read only after the default
// load is awaited via `ensureDefaultMonomersLibraryLoaded()`.
describe('StandaloneStructService (IndigoService) convert()', () => {
  beforeEach(() => {
    order.length = 0;

    // Vite's `?worker&inline` transform needs a Worker global, which Node lacks.
    vi.stubGlobal(
      'Worker',
      class {
        addEventListener = vi.fn();
        removeEventListener = vi.fn();
        postMessage = vi.fn();
        terminate = vi.fn();
      },
    );

    const defaultLoadGate = new Promise<void>((resolve) => {
      resolveDefaultLoad = resolve;
    });
    fakeEditor.ensureDefaultMonomersLibraryLoaded = vi.fn(async () => {
      await defaultLoadGate;
      order.push('default-library-loaded');
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('awaits the default monomers library before reading it into the convert command', async () => {
    const service = new StandaloneStructService({});

    // Fire-and-forget: the worker never replies in this test, and no
    // ketcherId was registered, so this call eventually rejects while
    // building its command options - after the ordering below has already
    // been captured. Passing `request-timeout: 0` (and catching the
    // rejection) avoids leaving a 30s timer running past the test.
    void service
      .convert(
        {
          struct: 'PEPTIDE1{A}$$V2.0',
          input_format: ChemicalMimeType.HELM,
          output_format: ChemicalMimeType.KET,
        },
        { 'request-timeout': 0 },
      )
      .catch(() => undefined);

    // Let the `convert()` call run up to its first await (on
    // ensureDefaultMonomersLibraryLoaded). It must not have read the
    // monomer library yet.
    await flushMicrotasks();
    expect(order).toEqual([]);

    resolveDefaultLoad();
    // Let the now-unblocked microtask chain run to the point where the
    // monomer library is read into the convert command's options.
    await flushMicrotasks();

    expect(order).toEqual(['default-library-loaded', 'monomer-library-read']);
  });

  const convertAndGetWorkerMessage = async (
    data: Parameters<StandaloneStructService['convert']>[0],
  ) => {
    const service = new StandaloneStructService({});
    service.addKetcherId('ketcher-id');
    const { worker } = service as unknown as {
      worker: { postMessage: ReturnType<typeof vi.fn> };
    };

    void service.convert(data, { 'request-timeout': 0 }).catch(() => undefined);
    await flushMicrotasks();
    resolveDefaultLoad();
    await flushMicrotasks();

    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    return worker.postMessage.mock.calls[0][0];
  };

  it('does not load or send the monomer library for KET to MOL', async () => {
    const message = await convertAndGetWorkerMessage({
      struct: '{"root":{"nodes":[]}}',
      input_format: ChemicalMimeType.KET,
      output_format: ChemicalMimeType.Mol,
    });

    expect(
      fakeEditor.ensureDefaultMonomersLibraryLoaded,
    ).not.toHaveBeenCalled();
    expect(order).toEqual([]);
    expect(message.data.options.monomerLibrary).toBeUndefined();
    expect(message.data.options['input-format']).toBeUndefined();
  });

  it('sends the monomer library when reading a molfile', async () => {
    const message = await convertAndGetWorkerMessage({
      struct: 'molfile',
      input_format: ChemicalMimeType.Mol,
      output_format: ChemicalMimeType.KET,
    });

    expect(fakeEditor.ensureDefaultMonomersLibraryLoaded).toHaveBeenCalled();
    expect(message.data.options.monomerLibrary).toBe('{}');
  });

  it.each([
    { secondStruct: 'second', replyOrder: [0, 1] },
    { secondStruct: 'first', replyOrder: [1, 0] },
  ])(
    'resolves overlapping conversions with their own worker replies: $secondStruct, $replyOrder',
    async ({ secondStruct, replyOrder }) => {
      vi.useFakeTimers();
      const { messages, reply } = mockConvertWorker();

      const service = new StandaloneStructService({});
      service.addKetcherId('ketcher-id');
      const convert = (struct: string, output_format: ChemicalMimeType) =>
        service.convert(
          { struct, input_format: ChemicalMimeType.KET, output_format },
          { 'request-timeout': 100 },
        );
      const first = convert('first', ChemicalMimeType.Mol);
      const second = convert(secondStruct, ChemicalMimeType.SDF);
      const outcome = vi.fn();
      void Promise.all([first, second]).then(outcome, outcome);

      for (const index of replyOrder) {
        reply({
          data: {
            type: Command.Convert,
            inputData: messages[index].data.struct,
            requestId: messages[index].requestId,
            payload: index === 0 ? 'first result' : 'second result',
          },
        } as MessageEvent);
      }

      await vi.advanceTimersByTimeAsync(200);
      service.destroy();
      expect(outcome).toHaveBeenCalledWith([
        { struct: 'first result', format: ChemicalMimeType.Mol },
        { struct: 'second result', format: ChemicalMimeType.SDF },
      ]);
    },
  );

  it('keeps an overlapping conversion timeout after another conversion fails', async () => {
    vi.useFakeTimers();
    const { messages, reply } = mockConvertWorker();
    const service = new StandaloneStructService({});
    service.addKetcherId('ketcher-id');
    const convert = (struct: string) =>
      service.convert(
        {
          struct,
          input_format: ChemicalMimeType.KET,
          output_format: ChemicalMimeType.SDF,
        },
        { 'request-timeout': 100 },
      );
    const first = expect(convert('first')).rejects.toThrow('conversion failed');
    const second = expect(convert('second')).rejects.toThrow(
      'convert operation timeout after 100ms',
    );

    reply({
      data: {
        type: Command.Convert,
        requestId: messages[0].requestId,
        hasError: true,
        error: 'conversion failed',
      },
    } as MessageEvent);
    await vi.advanceTimersByTimeAsync(100);

    await Promise.all([first, second]);
    service.destroy();
  });
});
