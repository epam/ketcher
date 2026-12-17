import { render } from '@testing-library/react';
import { vi } from 'vitest';

import ClipArea, { type ClipboardData } from './cliparea';

const SAFARI_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';

const molData: ClipboardData = { 'text/plain': 'MOL from Indigo' };
const ketData: ClipboardData = { 'text/plain': 'KET' };

class FakeClipboardItem {
  constructor(public readonly items: Record<string, Promise<Blob>>) {}
}

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

const setup = (clipboard: Partial<Clipboard> | undefined) => {
  vi.stubGlobal('isSecureContext', true);
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(SAFARI_USER_AGENT);
  vi.stubGlobal('ClipboardItem', FakeClipboardItem);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: clipboard,
  });

  const pending = deferred<ClipboardData | null>();
  const props = {
    formats: [],
    focused: () => true,
    onCopy: vi.fn(() => pending.promise),
    onCut: vi.fn(() => pending.promise),
    onPaste: vi.fn(async () => undefined),
    onLegacyCopy: vi.fn(() => ketData),
    onLegacyCut: vi.fn(() => ketData),
    onLegacyPaste: vi.fn(),
  };
  const { container } = render(<ClipArea {...props} />);

  const fire = (type: 'copy' | 'cut') => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const setData = vi.fn();
    Object.defineProperty(event, 'clipboardData', { value: { setData } });
    container.dispatchEvent(event);
    return { event, setData };
  };

  return { props, pending, fire };
};

const writtenText = async (write: ReturnType<typeof vi.fn>) => {
  const [[item]] = write.mock.calls[0] as [[FakeClipboardItem]];
  const blob = await item.items['text/plain'];
  return blob.text();
};

describe('ClipArea in Safari', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['copy', 'cut'] as const)(
    'starts the clipboard write inside the %s event and fills in the text from Indigo later',
    async (type) => {
      const write = vi.fn(() => Promise.resolve());
      const { props, pending, fire } = setup({ write });

      const { event, setData } = fire(type);

      expect(write).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(true);
      expect(setData).not.toHaveBeenCalled();
      expect(props.onLegacyCopy).not.toHaveBeenCalled();
      expect(props.onLegacyCut).not.toHaveBeenCalled();

      pending.resolve(molData);

      expect(await writtenText(write)).toBe('MOL from Indigo');
    },
  );

  it('rejects the clipboard content when there is nothing to copy', async () => {
    const write = vi.fn(() => Promise.resolve());
    const { pending, fire } = setup({ write });

    fire('copy');
    pending.resolve(null);

    const [[item]] = write.mock.calls[0] as unknown as [[FakeClipboardItem]];
    await expect(item.items['text/plain']).rejects.toThrow('Nothing to copy');
  });

  it.each(['copy', 'cut'] as const)(
    'keeps the synchronous %s when clipboard.write is missing',
    (type) => {
      const { props, fire } = setup(undefined);

      const { event, setData } = fire(type);

      expect(props.onCopy).not.toHaveBeenCalled();
      expect(props.onCut).not.toHaveBeenCalled();
      expect(setData).toHaveBeenCalledWith('text/plain', 'KET');
      expect(event.defaultPrevented).toBe(true);
    },
  );
});
