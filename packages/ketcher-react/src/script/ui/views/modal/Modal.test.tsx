import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ErrorsContext } from '../../../../contexts';
import { Modal } from './Modal';

vi.mock('ketcher-core', () => ({
  ketcherProvider: {
    getKetcher: () => ({ editor: { focusCliparea: vi.fn() } }),
  },
  KetcherLogger: { error: vi.fn() },
}));
vi.mock('../../dialog', () => ({
  default: {
    broken: () => {
      throw new Error('dialog render failed');
    },
    working: () => <div>working dialog</div>,
  },
}));

const renderModal = (name: string, errorHandler = vi.fn()) => {
  const onCancel = vi.fn();
  const onOk = vi.fn();

  const utils = render(
    <div>
      <span>canvas</span>
      <ErrorsContext.Provider value={{ errorHandler }}>
        <Modal
          modal={{ name, form: undefined, prop: undefined }}
          ketcherId="modal-test"
          onCancel={onCancel}
          onOk={onOk}
        />
      </ErrorsContext.Provider>
    </div>,
  );

  return { ...utils, onCancel, errorHandler };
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
    const { rerender, errorHandler } = renderModal('broken');

    rerender(
      <ErrorsContext.Provider value={{ errorHandler }}>
        <Modal
          modal={{ name: 'working', form: undefined, prop: undefined }}
          ketcherId="modal-test"
          onCancel={vi.fn()}
          onOk={vi.fn()}
        />
      </ErrorsContext.Provider>,
    );

    expect(screen.getByText('working dialog')).toBeInTheDocument();
  });
});
