import { getFullscreenElement } from './utils';

// Renders `<div data-ketcher-editor><div class="Ketcher-root"/></div>` into
// `container`, the shape Editor.tsx renders inside the host's element, and
// attaches `page` (the container or one of its ancestors) to the document.
const mountEditorIn = (
  container: HTMLElement,
  page: HTMLElement = container,
) => {
  const editor = document.createElement('div');
  editor.setAttribute('data-ketcher-editor', '');
  const ketcherRoot = document.createElement('div');
  ketcherRoot.className = 'Ketcher-root';
  editor.appendChild(ketcherRoot);
  container.appendChild(editor);
  document.body.appendChild(page);
};

describe('getFullscreenElement', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('returns the whole page when the editor is inside a modal dialog', () => {
    // #13063: a popup host renders the editor in a dialog. Fullscreen expands
    // the browser view, as F11 does, and the dialog keeps its size.
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    mountEditorIn(dialog);

    expect(getFullscreenElement()).toBe(document.documentElement);
  });

  it('returns the whole page when the editor is inside a <dialog> element', () => {
    const dialog = document.createElement('dialog');
    mountEditorIn(dialog);

    expect(getFullscreenElement()).toBe(document.documentElement);
  });

  it('returns the host container when the editor is embedded in a page', () => {
    const container = document.createElement('div');
    mountEditorIn(container);

    expect(getFullscreenElement()).toBe(container);
  });

  it('returns the marked container even when it is inside a dialog', () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const marked = document.createElement('div');
    marked.setAttribute('data-ketcher-fullscreen-container', '');
    dialog.appendChild(marked);
    mountEditorIn(marked, dialog);

    expect(getFullscreenElement()).toBe(marked);
  });
});
