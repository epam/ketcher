import { vi } from 'vitest';

import { render, screen } from '@testing-library/react';

import { TopToolbar, type PanelProps } from './TopToolbar';

const mockUseResizeObserver = vi.hoisted(() => vi.fn());

vi.mock('src/hooks', () => ({
  useAppContext: () => ({ ketcherId: 'test-ketcher' }),
  useResizeObserver: mockUseResizeObserver,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('ketcher-core', () => ({
  ketcherProvider: { getKetcher: () => ({ sendCustomAction: vi.fn() }) },
}));

vi.mock('./FileControls', () => ({ FileControls: () => null }));
vi.mock('./ClipboardControls', () => ({ ClipboardControls: () => null }));
vi.mock('./UndoRedo', () => ({ UndoRedo: () => null }));
vi.mock('./ZoomControls', () => ({ ZoomControls: () => null }));
vi.mock('./SystemControls', () => ({ SystemControls: () => null }));
vi.mock('./Divider', () => ({ Divider: () => null }));

vi.mock('./TopToolbarIconButton', () => ({
  TopToolbarIconButton: ({ testId }: { testId: string }) => (
    <button data-testid={testId} />
  ),
  TopToolbarCustomIconButton: ({ title }: { title: string }) => (
    <button data-testid={`custom-${title}`} />
  ),
}));

// The real component needs a redux store. Only the collapsed state matters
// here: the top element is always rendered, the rest only in the dropdown.
vi.mock('./ElementWithDropdown', () => ({
  ElementWithDropdown: ({
    topElement,
    dropDownElements,
  }: {
    topElement: JSX.Element;
    dropDownElements: JSX.Element[];
  }) => (
    <div data-testid="collapsed-dropdown" data-items={dropDownElements.length}>
      {topElement}
    </div>
  ),
}));

// Toolbar width needed with all Indigo buttons shown and the mode switcher
// reduced to its icon. Must match `collapseLimit` in TopToolbar.tsx.
const COLLAPSE_LIMIT = 830;
const CUSTOM_BUTTON_ADDITIONAL_WIDTH = 40;

const INDIGO_COLLAPSIBLE_BUTTON = 'Clean Up button';
const INDIGO_FIRST_BUTTON = 'Aromatize button';

const noop = () => undefined;

const createProps = (customButtonsCount = 0): PanelProps => ({
  className: '',
  disabledButtons: [],
  indigoVerification: false,
  hiddenButtons: [],
  shortcuts: {},
  onClear: noop,
  onFileOpen: noop,
  onSave: noop,
  onUndo: noop,
  onRedo: noop,
  onCopy: noop,
  onCopyMol: noop,
  onCopyKet: noop,
  onCopyImage: noop,
  onCut: noop,
  onPaste: noop,
  currentZoom: 1,
  onZoom: noop,
  onZoomIn: noop,
  onZoomOut: noop,
  onSettingsOpen: noop,
  onLayout: noop,
  onClean: noop,
  onAromatize: noop,
  onDearomatize: noop,
  onCalculate: noop,
  onCheck: noop,
  onAnalyse: noop,
  onMiew: noop,
  onToggleExplicitHydrogens: noop,
  onFullscreen: noop,
  onAbout: noop,
  onHelp: noop,
  isModeSwitcherDisabled: false,
  customButtons: Array.from({ length: customButtonsCount }, (_, index) => ({
    id: `custom-${index}`,
    imageLink: 'image.svg',
    title: `${index}`,
  })),
});

const renderToolbar = (width: number, customButtonsCount = 0) => {
  mockUseResizeObserver.mockReturnValue({ ref: vi.fn(), width });
  return render(<TopToolbar {...createProps(customButtonsCount)} />);
};

const expectIndigoExpanded = () => {
  expect(screen.getByTestId(INDIGO_FIRST_BUTTON)).toBeInTheDocument();
  expect(screen.getByTestId(INDIGO_COLLAPSIBLE_BUTTON)).toBeInTheDocument();
  expect(screen.queryByTestId('collapsed-dropdown')).not.toBeInTheDocument();
};

// Indigo buttons and custom buttons each collapse into their own dropdown.
const expectIndigoCollapsed = (dropdownsCount = 1) => {
  expect(screen.getByTestId(INDIGO_FIRST_BUTTON)).toBeInTheDocument();
  expect(
    screen.queryByTestId(INDIGO_COLLAPSIBLE_BUTTON),
  ).not.toBeInTheDocument();
  expect(screen.getAllByTestId('collapsed-dropdown')).toHaveLength(
    dropdownsCount,
  );
};

describe('TopToolbar collapse', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('collapses the Indigo buttons into a dropdown just below the limit', () => {
    renderToolbar(COLLAPSE_LIMIT - 1);

    expectIndigoCollapsed();
  });

  it('shows all Indigo buttons at the limit', () => {
    renderToolbar(COLLAPSE_LIMIT);

    expectIndigoExpanded();
  });

  it('shows all Indigo buttons on a wide toolbar', () => {
    renderToolbar(1376);

    expectIndigoExpanded();
  });

  it('collapses on a narrow toolbar', () => {
    renderToolbar(626);

    expectIndigoCollapsed();
  });

  it('collapses before the first measurement is available', () => {
    // useResizeObserver reports no width until the first measurement, and the
    // toolbar falls back to 50px, which is collapsed.
    mockUseResizeObserver.mockReturnValue({ ref: vi.fn(), width: undefined });
    render(<TopToolbar {...createProps()} />);

    expectIndigoCollapsed();
  });

  describe.each([1, 2, 3])('with %i custom button(s)', (count) => {
    const limit = COLLAPSE_LIMIT + count * CUSTOM_BUTTON_ADDITIONAL_WIDTH;

    it(`raises the limit by ${CUSTOM_BUTTON_ADDITIONAL_WIDTH}px per button and collapses below it`, () => {
      renderToolbar(limit - 1, count);

      // Custom buttons collapse together with the Indigo buttons.
      expectIndigoCollapsed(2);
    });

    it('keeps everything expanded at the raised limit', () => {
      renderToolbar(limit, count);

      expectIndigoExpanded();
      expect(screen.getAllByTestId(/^custom-/)).toHaveLength(count);
    });

    it('still collapses at the base limit that is enough without custom buttons', () => {
      renderToolbar(COLLAPSE_LIMIT, count);

      expectIndigoCollapsed(2);
    });
  });
});
