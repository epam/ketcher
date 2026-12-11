import { vi } from 'vitest';

import fullscreenActions from './fullscreen';

// Renders `<div data-ketcher-editor><div class="Ketcher-root"/></div>` into
// `host` and attaches `host` to the document.
const mountEditorIn = (host: HTMLElement) => {
  const editor = document.createElement('div');
  editor.setAttribute('data-ketcher-editor', '');
  const ketcherRoot = document.createElement('div');
  ketcherRoot.className = 'Ketcher-root';
  editor.appendChild(ketcherRoot);
  host.appendChild(editor);
  document.body.appendChild(host);
};

describe('fullscreen action', () => {
  const mockRequestFullscreen = vi.fn();

  beforeEach(() => {
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => null,
    });
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: mockRequestFullscreen,
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  // #13063: fullscreen expands the browser view, as F11 does. A popup or a
  // host container keeps its size, and dropdowns portaled to <body> stay
  // inside the fullscreen element (#7553).
  it.each([
    [
      'a modal dialog',
      () => {
        const dialog = document.createElement('div');
        dialog.setAttribute('role', 'dialog');
        return dialog;
      },
    ],
    ['a <dialog> element', () => document.createElement('dialog')],
    ['a host container', () => document.createElement('div')],
  ])(
    'requests fullscreen for the whole page when the editor is in %s',
    (_, createHost) => {
      mountEditorIn(createHost());

      (fullscreenActions.fullscreen.action as () => void)();

      expect(mockRequestFullscreen).toHaveBeenCalledTimes(1);
      expect(mockRequestFullscreen.mock.contexts[0]).toBe(
        document.documentElement,
      );
    },
  );
});
