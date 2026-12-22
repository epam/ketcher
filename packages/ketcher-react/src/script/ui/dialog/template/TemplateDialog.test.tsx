import { vi } from 'vitest';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Struct } from 'ketcher-core';
import { TemplateDialog } from './TemplateDialog';

const { mockGetTemplateLibrarySdf, mockDispatch, mockSavedData } = vi.hoisted(
  () => ({
    mockGetTemplateLibrarySdf: vi.fn(),
    mockDispatch: vi.fn(),
    mockSavedData: vi.fn(),
  }),
);

vi.mock('ketcher-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ketcher-core')>();
  return {
    ...actual,
    KetcherLogger: {
      error: vi.fn(),
    },
  };
});

vi.mock('./templateLibrarySdf', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./templateLibrarySdf')>()),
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
          mockSavedData(await getData());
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

const createTemplate = (name: string) => {
  const struct = new Struct();
  struct.name = name;
  return {
    struct,
    props: { atomid: 0, bondid: 0, group: 'User Templates', name },
  };
};

const snackbar = (text: string) =>
  expect.objectContaining({ type: 'SHOW_SNACKBAR_NOTIFICATION', data: text });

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
    mockGetTemplateLibrarySdf.mockResolvedValue({
      sdf: 'serialized template',
      skipped: [],
    });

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
    expect(mockSavedData).toHaveBeenCalledWith('serialized template');
    expect(mockDispatch).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SHOW_SNACKBAR_NOTIFICATION' }),
    );
  });

  it('saves the exported templates and warns about the skipped ones', async () => {
    mockGetTemplateLibrarySdf.mockResolvedValue({
      sdf: 'benzene record',
      skipped: [{ name: 'Unresolved', reason: 'cannot be written' }],
    });

    render(
      <TemplateDialog
        {...defaultProps}
        lib={[createTemplate('Benzene'), createTemplate('Unresolved')]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save to SDF' }));

    await waitFor(() =>
      expect(mockSavedData).toHaveBeenCalledWith('benzene record'),
    );
    expect(mockDispatch).toHaveBeenCalledWith(
      snackbar(
        'Saved without the templates that could not be exported: Unresolved (cannot be written)',
      ),
    );
  });

  it('saves no file and says so when every template is skipped', async () => {
    mockGetTemplateLibrarySdf.mockResolvedValue({
      sdf: '',
      skipped: [{ name: 'Unresolved', reason: 'cannot be written' }],
    });

    render(
      <TemplateDialog {...defaultProps} lib={[createTemplate('Unresolved')]} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save to SDF' }));

    await waitFor(() => expect(mockSavedData).toHaveBeenCalledWith(''));
    expect(mockDispatch).toHaveBeenCalledWith(
      snackbar(
        'No templates could be exported: Unresolved (cannot be written)',
      ),
    );
  });

  it('dispatches a snackbar notification when the export is rejected on Save to SDF', async () => {
    mockGetTemplateLibrarySdf.mockRejectedValue(new Error('Conversion failed'));

    render(<TemplateDialog {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Save to SDF' }));

    await waitFor(() =>
      expect(mockDispatch).toHaveBeenCalledWith(
        snackbar('The templates could not be exported.'),
      ),
    );
  });
});
