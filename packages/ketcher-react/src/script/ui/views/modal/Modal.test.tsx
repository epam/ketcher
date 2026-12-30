import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ErrorsContext } from '../../../../contexts';
import { Modal } from './Modal';

const { focusCliparea } = vi.hoisted(() => ({ focusCliparea: vi.fn() }));

vi.mock('ketcher-core', () => ({
  ketcherProvider: {
    getKetcher: () => ({ editor: { focusCliparea } }),
  },
  KetcherLogger: { error: vi.fn() },
}));
vi.mock('../../dialog', () => ({
  default: {
    broken: () => {
      throw new Error('dialog render failed');
    },
    working: () => <div>working dialog</div>,
    nested: () => <div>nested dialog</div>,
  },
}));

// ModalContent moves focus to the canvas in a setTimeout(0) on unmount.
const flushFocusTimer = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 10)));

// The same tree for render and rerender, so React updates the Modal in place
// instead of remounting it.
const modalTree = (
  name: string,
  errorHandler: (message: string) => void,
  onCancel: () => void,
) => (
  <div>
    <span>canvas</span>
    <ErrorsContext.Provider value={{ errorHandler }}>
      <Modal
        modal={{ name, form: undefined, prop: undefined }}
        ketcherId="modal-test"
        onCancel={onCancel}
        onOk={vi.fn()}
      />
    </ErrorsContext.Provider>
  </div>
);

const renderModal = (
  name: string,
  errorHandler = vi.fn(),
  onCancel: () => void = vi.fn(),
) => {
  const utils = render(modalTree(name, errorHandler, onCancel));
  const showDialog = (nextName: string) =>
    utils.rerender(modalTree(nextName, errorHandler, onCancel));

  return { ...utils, onCancel, errorHandler, showDialog };
};

describe('Modal error boundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('closes a dialog that throws while rendering and reports the error', () => {
    const { onCancel, errorHandler } = renderModal('broken');

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(errorHandler).toHaveBeenCalledTimes(1);
    expect(errorHandler).toHaveBeenCalledWith('dialog render failed');
    expect(screen.queryByTestId('broken-dialog')).not.toBeInTheDocument();
    expect(screen.getByText('canvas')).toBeInTheDocument();
  });

  it('renders the next dialog after a crashed one', () => {
    // Closing a crashed nested dialog restores its parent without the modal
    // ever being empty, so the same boundary must clear its error.
    const { showDialog } = renderModal('broken');

    showDialog('working');

    expect(screen.getByText('working dialog')).toBeInTheDocument();
  });

  it('reports the error to the host even when closing the dialog throws', () => {
    const throwingCancel = vi.fn(() => {
      throw new Error('cancel failed');
    });

    const { errorHandler } = renderModal('broken', vi.fn(), throwingCancel);

    expect(throwingCancel).toHaveBeenCalledTimes(1);
    expect(errorHandler).toHaveBeenCalledWith('dialog render failed');
  });

  it('closes the dialog even when the host errorHandler throws', () => {
    const throwingHandler = vi.fn(() => {
      throw new Error('host handler failed');
    });

    const { onCancel } = renderModal('broken', throwingHandler);

    expect(throwingHandler).toHaveBeenCalledWith('dialog render failed');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('keeps focus in the dialog when switching to a nested dialog', async () => {
    // Let focus timers from earlier tests' unmounts fire first.
    await flushFocusTimer();
    focusCliparea.mockClear();

    const { showDialog, unmount } = renderModal('working');

    // atomProps -> periodic table style switch: the name changes, the modal
    // stays open. The dialog container must not remount, or its cleanup
    // moves focus to the canvas behind the new dialog.
    showDialog('nested');
    await flushFocusTimer();

    expect(screen.getByText('nested dialog')).toBeInTheDocument();
    expect(focusCliparea).not.toHaveBeenCalled();

    // Control: closing the dialog does move focus back to the canvas.
    unmount();
    await flushFocusTimer();
    expect(focusCliparea).toHaveBeenCalledTimes(1);
  });
});
