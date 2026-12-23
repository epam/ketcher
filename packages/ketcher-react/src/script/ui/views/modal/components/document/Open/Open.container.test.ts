import { vi } from 'vitest';
import { setAnalyzingFile } from '../../../../../state/request';

const loadAction = { type: 'LOAD_THUNK' };

vi.mock('../../../../../state', () => ({
  load: vi.fn(() => loadAction),
}));
vi.mock('../../../../../state/options', () => ({
  changeImage: vi.fn(),
}));
vi.mock('../../../../../component/cliparea/cliparea', () => ({
  canExecuteClipboardCommand: vi.fn(),
}));
vi.mock('ketcher-core', async (importOriginal) => {
  const { waitForPaint } =
    await importOriginal<typeof import('ketcher-core')>();
  return { KetcherLogger: { error: vi.fn() }, waitForPaint };
});
// Keep the connected component out of the test: only the dispatch mapping is checked.
vi.mock('./Open', () => ({ default: () => null }));

const { load } = await import('../../../../../state');
const { canExecuteClipboardCommand } =
  await import('../../../../../component/cliparea/cliparea');
const { KetcherLogger } = await import('ketcher-core');
const { mapDispatchToProps } = await import('./Open.container');

describe('Open dialog onOk', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'setTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['Open as New Project', false],
    ['Add to Canvas', true],
  ])(
    '%s: shows the loader and waits for a frame before loading',
    async (_label, fragment) => {
      const dispatch = vi.fn();
      const { onOk } = mapDispatchToProps(dispatch);

      onOk({ structStr: '{"root":{"nodes":[]}}', fragment });

      // The loader is set synchronously; loading has not started yet.
      expect(dispatch).toHaveBeenCalledTimes(1);
      expect(dispatch).toHaveBeenNthCalledWith(1, setAnalyzingFile(true));
      expect(load).not.toHaveBeenCalled();

      // A microtask yield is not enough: load must wait for a real frame.
      await Promise.resolve();
      expect(load).not.toHaveBeenCalled();

      // The animation frame runs; the timer after the paint is still pending.
      vi.advanceTimersToNextFrame();
      await Promise.resolve();
      expect(load).not.toHaveBeenCalled();

      // After the paint the timer fires and loading starts.
      await vi.runAllTimersAsync();
      expect(load).toHaveBeenCalledTimes(1);
      expect(load).toHaveBeenCalledWith('{"root":{"nodes":[]}}', {
        fragment,
        'input-format': undefined,
      });
      expect(dispatch).toHaveBeenCalledTimes(2);
      expect(dispatch).toHaveBeenNthCalledWith(2, loadAction);
    },
  );

  it('hides the loader again when the load rejects', async () => {
    const error = new Error('load failed before its try block');
    const dispatch = vi.fn((action) =>
      action === loadAction ? Promise.reject(error) : undefined,
    );
    const { onOk } = mapDispatchToProps(dispatch);

    onOk({ structStr: 'C', fragment: false });
    await vi.runAllTimersAsync();

    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      setAnalyzingFile(true),
      loadAction,
      setAnalyzingFile(false),
    ]);
    expect(KetcherLogger.error).toHaveBeenCalledWith(
      'Open.container.ts::onOk',
      error,
    );
  });

  it('ignores a null result from the Enter key handler', async () => {
    const dispatch = vi.fn();
    const { onOk } = mapDispatchToProps(dispatch);

    expect(() => onOk(null as never)).not.toThrow();
    await vi.runAllTimersAsync();

    expect(dispatch).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(canExecuteClipboardCommand).not.toHaveBeenCalled();
  });
});
