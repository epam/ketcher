import { vi } from 'vitest';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Struct } from 'ketcher-core';
import { TemplateDialog } from './TemplateDialog';

const { mockGetTemplateLibrarySdf, mockDispatch } = vi.hoisted(() => ({
  mockGetTemplateLibrarySdf: vi.fn(),
  mockDispatch: vi.fn(),
}));

vi.mock('ketcher-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ketcher-core')>();
  return {
    ...actual,
    KetcherLogger: {
      error: vi.fn(),
    },
  };
});

vi.mock('./templateLibrarySdf', () => ({
  getTemplateLibrarySdf: mockGetTemplateLibrarySdf,
}));

vi.mock('../../../../hooks', () => ({
  useAppContext: () => ({ ketcherId: 'ketcher-id' }),
}));

vi.mock('react-redux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-redux')>()),
  useDispatch: () => mockDispatch,
}));

vi.mock('../../views/components', () => ({
  Dialog: ({ children, footerContent }) => (
    <div>
      {children}
      {footerContent}
    </div>
  ),
}));

vi.mock('../../component/view/savebutton', () => ({
  SaveButton: ({ children, getData, onError }) => (
    <button
      type="button"
      onClick={async () => {
        try {
          await getData();
        } catch (e) {
          onError(e);
        }
      }}
    >
      {children}
    </button>
  ),
}));

vi.mock('./TemplateTable', () => ({ default: () => null }));
vi.mock('components', () => ({ Icon: () => null }));
vi.mock('./useSaltsAndSolvets', () => ({ default: () => [] }));

const defaultProps = {
  filter: '',
  group: 'User Templates',
  lib: [],
  selected: null,
  tab: 0,
  saltsAndSolvents: [],
  functionalGroups: [],
  onAttach: vi.fn(),
  onCancel: vi.fn(),
  onChangeGroup: vi.fn(),
  onDelete: vi.fn(),
  onFilter: vi.fn(),
  onOk: vi.fn(),
  onSelect: vi.fn(),
  onTabChange: vi.fn(),
};

describe('TemplateDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not serialize a reaction with an R-Group fragment when opened', async () => {
    const struct = new Struct();
    struct.name = 'Reaction with R-Group fragment';
    const template = {
      struct,
      props: {
        atomid: 0,
        bondid: 0,
        group: 'User Templates',
        name: 'Reaction with R-Group fragment',
      },
    };
    mockGetTemplateLibrarySdf.mockResolvedValue('serialized template');

    expect(() =>
      render(<TemplateDialog {...defaultProps} lib={[template]} />),
    ).not.toThrow();
    expect(mockGetTemplateLibrarySdf).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Save to SDF' }));

    await waitFor(() =>
      expect(mockGetTemplateLibrarySdf).toHaveBeenCalledWith('ketcher-id', [
        template,
      ]),
    );
    expect(mockDispatch).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SHOW_SNACKBAR_NOTIFICATION' }),
    );
  });

  it('dispatches a snackbar notification when the export is rejected on Save to SDF', async () => {
    mockGetTemplateLibrarySdf.mockRejectedValue(new Error('Conversion failed'));

    render(<TemplateDialog {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Save to SDF' }));

    await waitFor(() =>
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'SHOW_SNACKBAR_NOTIFICATION',
          data: 'Some templates could not be exported.',
        }),
      ),
    );
  });
});
