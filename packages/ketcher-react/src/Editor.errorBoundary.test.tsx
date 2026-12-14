import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Editor } from './Editor';

vi.mock('ketcher-core', () => ({
  ketcherProvider: { getIndexById: () => 0 },
  KetcherLogger: { error: vi.fn() },
}));
vi.mock('./MicromoleculesEditor', () => ({
  MicromoleculesEditor: ({
    onSetKetcherId,
  }: {
    onSetKetcherId: (id: string) => void;
  }) => (
    <button
      data-testid="micro-editor"
      onClick={() => onSetKetcherId('error-boundary-test')}
    >
      Micro editor
    </button>
  ),
}));
vi.mock(
  'ketcher-macromolecules',
  () => ({
    __esModule: true,
    default: () => {
      throw new Error('macro render failed');
    },
  }),
  { virtual: true },
);
vi.mock('./script/ui/views/toolbars/ModeControl', () => ({
  ModeControl: () => null,
}));
vi.mock('./script/ui/views/components', () => ({
  LoadingCircles: () => null,
}));

describe('Editor error boundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('contains a macromolecules render error and keeps the molecules editor', async () => {
    const errorHandler = vi.fn();

    render(
      <div>
        <span>host content</span>
        <Editor
          {...({ errorHandler } as unknown as ComponentProps<typeof Editor>)}
        />
      </div>,
    );

    fireEvent.click(screen.getByTestId('micro-editor'));

    expect(
      await screen.findByTestId('ketcher-error-fallback'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('micro-editor')).toBeInTheDocument();
    expect(screen.getByText('host content')).toBeInTheDocument();
    expect(errorHandler).toHaveBeenCalledTimes(1);
    expect(errorHandler).toHaveBeenCalledWith('macro render failed');
  });
});
