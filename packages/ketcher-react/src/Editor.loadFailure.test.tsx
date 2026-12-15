import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { StructServiceProvider } from 'ketcher-core';
import { Editor } from './Editor';

const fakeKetcher = {
  id: 'load-failure-test',
  editor: {
    event: { monomerWizardStateChange: { add: vi.fn(), remove: vi.fn() } },
    focusCliparea: vi.fn(),
    closeMonomerCreationWizard: vi.fn(),
  },
};

vi.mock('ketcher-core', () => ({
  ketcherProvider: { getIndexById: () => 0 },
  KetcherLogger: { error: vi.fn() },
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
// The code of the macromolecules editor cannot be loaded: its import rejects,
// as it does when the chunk fails to download.
vi.mock('ketcher-macromolecules', () => {
  throw new Error('macromolecules code failed to load');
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

describe('Editor when the macromolecules editor code fails to load', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the fallback on every switch to macromolecules mode and keeps the molecules editor', async () => {
    const errorHandler = vi.fn();
    const onInit = vi.fn();
    render(
      <Editor
        staticResourcesUrl=""
        structServiceProvider={structServiceProvider}
        errorHandler={errorHandler}
        onInit={onInit}
      />,
    );
    fireEvent.click(screen.getByTestId('micro-editor'));

    await screen.findByTestId('ketcher-error-fallback');
    expect(errorHandler).toHaveBeenCalledTimes(1);
    expect(onInit).toHaveBeenCalledTimes(1);

    const [macroArea, microArea] = Array.from(
      document.querySelectorAll<HTMLElement>('[data-ketcher-editor]'),
    );

    // The failed import is kept until the page reloads, so the retry on the
    // switch fails again and is reported once more.
    fireEvent.click(screen.getByTestId('mode-toggle'));
    expect(
      await within(macroArea).findByTestId('ketcher-error-fallback'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('macro-editor')).toBeNull();
    expect(errorHandler).toHaveBeenCalledTimes(2);

    fireEvent.click(within(macroArea).getByTestId('mode-toggle'));
    expect(microArea).toBeVisible();
    expect(screen.getByTestId('micro-editor')).toBeInTheDocument();
  });
});
