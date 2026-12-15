import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { StructServiceProvider } from 'ketcher-core';
import { Editor } from './Editor';

const makeFakeCore = () => {
  const signal = () => ({ add: vi.fn(), remove: vi.fn() });
  return {
    events: {
      switchToMacromoleculesMode: signal(),
      switchToMoleculesMode: signal(),
      openMonomerCreationWizard: signal(),
    },
    ensureDefaultMonomersLibraryLoaded: vi.fn(() => Promise.resolve()),
    switchToMacromolecules: vi.fn(),
    switchToMicromolecules: vi.fn(),
  };
};

// What the mocked macromolecules editor does on its next render, and the
// fake core editor it reports through onInit when it renders fine.
const macro = vi.hoisted((): { shouldThrow: boolean; core: unknown } => ({
  shouldThrow: true,
  core: undefined,
}));
const { loggerError } = vi.hoisted(() => ({ loggerError: vi.fn() }));

const fakeKetcher = {
  id: 'error-boundary-test',
  editor: {
    event: { monomerWizardStateChange: { add: vi.fn(), remove: vi.fn() } },
    focusCliparea: vi.fn(),
    closeMonomerCreationWizard: vi.fn(),
  },
};

vi.mock('ketcher-core', () => ({
  ketcherProvider: { getIndexById: () => 0 },
  KetcherLogger: { error: loggerError },
}));
vi.mock('./MicromoleculesEditor', () => ({
  MicromoleculesEditor: ({
    onSetKetcherId,
    onInit,
  }: {
    onSetKetcherId: (id: string) => void;
    onInit: (ketcher: typeof fakeKetcher) => void;
  }) => (
    <button
      data-testid="micro-editor"
      onClick={() => {
        onSetKetcherId(fakeKetcher.id);
        onInit(fakeKetcher);
      }}
    >
      Micro editor
    </button>
  ),
}));
vi.mock('ketcher-macromolecules', async () => {
  const { useEffect } = await import('react');
  const MacromoleculesEditor = ({
    onInit,
    togglerComponent,
  }: {
    onInit: (core: unknown) => void;
    togglerComponent?: JSX.Element;
  }) => {
    if (macro.shouldThrow) throw new Error('macro render failed');
    // Like the real editor: create the core editor once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => onInit(macro.core), []);
    return <div data-testid="macro-editor">{togglerComponent}</div>;
  };
  return { __esModule: true, default: MacromoleculesEditor };
});
vi.mock('./script/ui/views/toolbars/ModeControl', () => ({
  ModeControl: ({
    toggle,
    isPolymerEditor,
  }: {
    toggle: (value: boolean) => void;
    isPolymerEditor: boolean;
  }) => (
    <button data-testid="mode-toggle" onClick={() => toggle(!isPolymerEditor)}>
      {isPolymerEditor ? 'to molecules' : 'to macromolecules'}
    </button>
  ),
}));
vi.mock('./script/ui/views/components', () => ({
  LoadingCircles: () => null,
}));

const structServiceProvider: StructServiceProvider = {
  mode: 'standalone',
  createStructService: () => {
    throw new Error('not used by these tests');
  },
};

const renderEditor = (props: Partial<ComponentProps<typeof Editor>> = {}) => {
  const errorHandler = vi.fn();
  const onInit = vi.fn();

  render(
    <div>
      <span>host content</span>
      <Editor
        staticResourcesUrl=""
        structServiceProvider={structServiceProvider}
        errorHandler={errorHandler}
        onInit={onInit}
        {...props}
      />
    </div>,
  );
  fireEvent.click(screen.getByTestId('micro-editor'));

  return { errorHandler, onInit };
};

// The two editor areas are the wrappers with data-ketcher-editor, macro first.
const editorAreas = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-ketcher-editor]'));

// Lets the library-loaded promise in the mode switch settle.
const flushMicrotasks = () => act(() => Promise.resolve());

describe('Editor error boundary', () => {
  beforeEach(() => {
    macro.shouldThrow = true;
    macro.core = makeFakeCore();
    loggerError.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('contains a macromolecules render error and keeps the molecules editor', async () => {
    const { errorHandler } = renderEditor();

    expect(
      await screen.findByTestId('ketcher-error-fallback'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('micro-editor')).toBeInTheDocument();
    expect(screen.getByText('host content')).toBeInTheDocument();
    expect(errorHandler).toHaveBeenCalledTimes(1);
    expect(errorHandler).toHaveBeenCalledWith('macro render failed');
  });

  it('still calls the host onInit when the macromolecules editor crashes', async () => {
    const { onInit } = renderEditor();

    await screen.findByTestId('ketcher-error-fallback');

    expect(onInit).toHaveBeenCalledTimes(1);
    expect(onInit).toHaveBeenCalledWith(fakeKetcher);
  });

  it('keeps the mode toggler in the fallback so the user can get back to molecules', async () => {
    renderEditor();
    await screen.findByTestId('ketcher-error-fallback');
    const [macroArea, microArea] = editorAreas();

    // Switch to macromolecules mode: the crash repeats, and the fallback
    // still offers the toggler.
    fireEvent.click(screen.getByTestId('mode-toggle'));
    expect(macroArea).toBeVisible();
    expect(microArea).not.toBeVisible();
    const toggle = within(macroArea).getByTestId('mode-toggle');
    expect(toggle).toHaveTextContent('to molecules');
    // The molecules editor works, so the text sends the user there and does
    // not ask for a reload.
    expect(
      within(macroArea).getByText('Macromolecules mode stopped working'),
    ).toBeInTheDocument();
    expect(within(macroArea).queryByText(/Reload the page/)).toBeNull();

    fireEvent.click(toggle);
    expect(microArea).toBeVisible();
    expect(macroArea).not.toBeVisible();
  });

  it('renders the macromolecules editor again on the next switch after a crash', async () => {
    const { errorHandler } = renderEditor();
    await screen.findByTestId('ketcher-error-fallback');

    macro.shouldThrow = false;
    fireEvent.click(screen.getByTestId('mode-toggle'));

    expect(await screen.findByTestId('macro-editor')).toBeInTheDocument();
    expect(
      screen.queryByTestId('ketcher-error-fallback'),
    ).not.toBeInTheDocument();
    expect(errorHandler).toHaveBeenCalledTimes(1);
  });

  it('never calls into a macromolecules editor that crashed after it started', async () => {
    const crashedCore = makeFakeCore();
    macro.core = crashedCore;
    macro.shouldThrow = false;
    renderEditor();
    await screen.findByTestId('macro-editor');

    // The started editor crashes on its next render: the switch to
    // macromolecules mode.
    macro.shouldThrow = true;
    fireEvent.click(screen.getByTestId('mode-toggle'));
    await screen.findByTestId('ketcher-error-fallback');
    await flushMicrotasks();

    // Back to molecules through the fallback's toggler.
    fireEvent.click(screen.getByTestId('mode-toggle'));
    await flushMicrotasks();

    expect(crashedCore.switchToMacromolecules).not.toHaveBeenCalled();
    expect(crashedCore.switchToMicromolecules).not.toHaveBeenCalled();

    // Retry: a fresh editor starts and takes the molecules structure.
    const freshCore = makeFakeCore();
    macro.core = freshCore;
    macro.shouldThrow = false;
    fireEvent.click(screen.getByTestId('mode-toggle'));
    await screen.findByTestId('macro-editor');
    await flushMicrotasks();

    expect(freshCore.switchToMacromolecules).toHaveBeenCalledTimes(1);
    expect(crashedCore.switchToMacromolecules).not.toHaveBeenCalled();
  });

  it('ignores an errorHandler that is not a function', async () => {
    // @ts-expect-error A host may pass anything at runtime; it must be ignored.
    renderEditor({ errorHandler: 'not a function' });

    expect(
      await screen.findByTestId('ketcher-error-fallback'),
    ).toBeInTheDocument();
    // Calling it would throw, and the boundary would log that throw.
    expect(loggerError).not.toHaveBeenCalledWith(
      'KetcherErrorBoundary::macromolecules-editor::onError',
      expect.anything(),
    );
  });
});
