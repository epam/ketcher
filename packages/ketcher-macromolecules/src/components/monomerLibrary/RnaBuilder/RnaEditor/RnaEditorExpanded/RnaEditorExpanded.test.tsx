import { vi } from 'vitest';
import { withThemeAndStoreProvider } from 'src/testUtils/storeProviders';

import {
  Entities,
  LabeledNodesWithPositionInSequence,
  MonomerItemType,
  MonomerOrAmbiguousType,
  STRAND_TYPE,
  Struct,
} from 'ketcher-core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Provider as StoreProvider } from 'react-redux';
import { ThemeProvider } from '@emotion/react';
import { createTheme } from '@mui/material/styles';
import { merge } from 'lodash';
import { RnaEditorExpanded } from 'components/monomerLibrary/RnaBuilder/RnaEditor/RnaEditorExpanded/RnaEditorExpanded';
import { EmptyFunction } from 'helpers';
import { configureAppStore } from 'state';
import {
  setActivePreset,
  setActiveRnaBuilderItem,
  setActivePresetMonomerGroup,
  setSequenceSelection,
  setIsEditMode,
  startPresetDuplication,
  RnaBuilderPresetsItem,
} from 'state/rna-builder';
import { MonomerGroups } from 'src/constants';
import { UpdateSequenceInRNABuilder } from 'components/modal/UpdateSequenceInRNABuilder/UpdateSequenceInRNABuilder';
import { defaultTheme } from 'theming/defaultTheme';
const testTheme = merge(createTheme(), { ketcher: defaultTheme });

const { useLayoutModeMock, useIsCompactViewMock } = vi.hoisted(() => ({
  useLayoutModeMock: vi.fn(() => 'sequence-layout-mode'),
  useIsCompactViewMock: vi.fn(() => true),
}));
const mockEditorEvents = {
  keyDown: { add: () => true, remove: () => true },
  cancelSequenceEditInRNABuilderMode: { add: () => true, remove: () => true },
};

vi.mock('hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('hooks')>()),
  useLayoutMode: () => useLayoutModeMock(),
  useIsCompactView: () => useIsCompactViewMock(),
}));

describe('Test Rna Editor Expanded component', () => {
  afterEach(() => {
    useIsCompactViewMock.mockReturnValue(true);
  });

  describe('deferred library scrolling', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.clearAllTimers();
      vi.useRealTimers();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    const renderPresetEditor = () =>
      render(
        withThemeAndStoreProvider(
          <>
            <div data-rna-preset-item-name="Preset" data-testid="preset-item" />
            <RnaEditorExpanded isEditMode onDuplicate={EmptyFunction} />
          </>,
          {
            rnaBuilder: {
              activePreset: {
                name: 'Preset',
                nameInList: 'Preset',
                sugar: { label: 'R', props: { MonomerName: 'R' } },
                base: { label: 'A', props: { MonomerName: 'A' } },
              },
              activeRnaBuilderItem: RnaBuilderPresetsItem.Presets,
              presetsDefault: [],
              presetsCustom: [],
              groupItemValidations: {
                [MonomerGroups.BASES]: [],
                [MonomerGroups.SUGARS]: [],
                [MonomerGroups.PHOSPHATES]: [],
              },
            },
          },
        ),
      );

    it.each(['selection', 'save'])(
      'scrolls to the preset after %s while mounted',
      (action) => {
        const { unmount } = renderPresetEditor();
        const scrollIntoView = vi.spyOn(
          screen.getByTestId('preset-item'),
          'scrollIntoView',
        );

        fireEvent.click(
          screen.getByTestId(
            action === 'save' ? 'save-btn' : 'name-your-structure-editbox',
          ),
        );

        expect(scrollIntoView).not.toHaveBeenCalled();
        act(() => {
          vi.advanceTimersByTime(100);
        });
        expect(scrollIntoView).toHaveBeenCalledOnce();
        unmount();
      },
    );

    it.each(['selection', 'repeated selection', 'save'])(
      'does not access a disposed document after %s and unmount',
      (action) => {
        const { unmount } = renderPresetEditor();
        const target = screen.getByTestId(
          action === 'save' ? 'save-btn' : 'name-your-structure-editbox',
        );
        fireEvent.click(target);
        if (action === 'repeated selection') {
          fireEvent.click(target);
        }

        unmount();
        vi.stubGlobal('document', undefined);

        expect(() => vi.advanceTimersByTime(100)).not.toThrow();
      },
    );
  });

  it('brings back the duplicated preset when Duplicate and Edit is cancelled (#4447)', () => {
    const store = configureAppStore({});
    const original = { name: 'A', nameInList: 'A' };
    store.dispatch(setActivePreset(original));
    store.dispatch(startPresetDuplication({ ...original, name: 'A_Copy' }));
    store.dispatch(setIsEditMode(true));

    render(
      <ThemeProvider theme={testTheme}>
        <StoreProvider store={store}>
          <RnaEditorExpanded isEditMode onDuplicate={EmptyFunction} />
        </StoreProvider>
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByTestId('cancel-btn'));

    expect(store.getState().rnaBuilder.activePreset.name).toBe('A');
    expect(store.getState().rnaBuilder.presetBeforeDuplicate).toBeNull();
  });

  it('should render correctly in edit mode', async () => {
    render(
      withThemeAndStoreProvider(
        <RnaEditorExpanded isEditMode onDuplicate={EmptyFunction} />,
        {
          rnaBuilder: {
            activePreset: {
              name: '',
              nameInList: '',
              sugar: undefined,
              phosphate: undefined,
              base: undefined,
            },
          },
        },
      ),
    );

    const rnaEditorExpanded = screen.getByTestId('rna-editor-expanded');
    const cancelBtn = screen.getByTestId('cancel-btn');
    const addToPresetsBtn = screen.getByTestId('add-to-presets-btn');

    fireEvent.click(addToPresetsBtn);
    fireEvent.click(cancelBtn);

    expect(rnaEditorExpanded).toMatchSnapshot();
  });

  it('should render correctly in edit mode with modification of sequence', async () => {
    render(
      withThemeAndStoreProvider(
        <RnaEditorExpanded isEditMode onDuplicate={EmptyFunction} />,
        {
          editor: {
            editor: {
              isSequenceEditInRNABuilderMode: true,
              events: mockEditorEvents,
            },
          },
          rnaBuilder: {
            activePreset: {},
            sequenceSelectionName: '2 nucleotides',
            sequenceSelection: [
              {
                type: Entities.Nucleotide,
                baseLabel: 'A',
                sugarLabel: 'R',
                phosphateLabel: 'P',
                nodeIndexOverall: 0,
                hasR1Connection: false,
              },
              {
                type: Entities.Nucleotide,
                baseLabel: 'C',
                sugarLabel: 'R',
                phosphateLabel: 'P',
                nodeIndexOverall: 1,
                hasR1Connection: true,
              },
            ],
            presetsDefault: [],
            presetsCustom: [],
          },
        },
      ),
    );

    const rnaEditorExpanded = screen.getByTestId('rna-editor-expanded');

    // In sequence edit mode the phosphate position picker is shown but disabled
    // (req 5.2 of #9120).
    expect(
      screen.getByRole('button', { name: 'Select phosphate position' }),
    ).toBeDisabled();
    expect(rnaEditorExpanded).toMatchSnapshot();
  });

  it('should apply the active monomer group when mounting in edit mode', () => {
    const base: MonomerItemType = {
      label: 'Base',
      props: {
        MonomerCaps: {},
        MonomerName: 'Base',
        MonomerNaturalAnalogCode: 'B',
        Name: 'Base',
      },
      struct: new Struct(),
    };
    const sugar: MonomerItemType = {
      label: 'Sugar',
      props: {
        MonomerCaps: {},
        MonomerName: 'Sugar',
        MonomerNaturalAnalogCode: 'S',
        Name: 'Sugar',
      },
      struct: new Struct(),
    };

    render(
      withThemeAndStoreProvider(
        <RnaEditorExpanded isEditMode onDuplicate={EmptyFunction} />,
        {
          rnaBuilder: {
            activePreset: {
              name: '',
              nameInList: '',
              base,
              sugar: undefined,
              phosphate: undefined,
            },
            activePresetMonomerGroup: {
              groupName: MonomerGroups.SUGARS,
              groupItem: sugar,
            },
            activeRnaBuilderItem: MonomerGroups.SUGARS,
            isEditMode: true,
          },
        },
      ),
    );

    expect(screen.getByTestId('name-your-structure-editbox')).toHaveValue(
      'Sugar(Base)',
    );
  });

  it('should render correctly in view mode', async () => {
    const onDuplicateHandler = vi.fn();

    render(
      withThemeAndStoreProvider(
        <RnaEditorExpanded
          isEditMode={false}
          onDuplicate={onDuplicateHandler}
        />,
        {
          rnaBuilder: {
            activePreset: {
              name: 'MyRna',
              sugar: {
                props: {
                  MonomerName: '',
                },
              },
              phosphate: {
                props: {
                  MonomerName: '',
                },
              },
              base: {
                props: {
                  MonomerName: '',
                },
              },
              nameInList: 'MyRna',
            },
            presetsDefault: [],
            presetsCustom: [],
          },
        },
      ),
    );

    const rnaEditorExpanded = screen.getByTestId('rna-editor-expanded');
    const editBtn = screen.getByTestId('edit-btn');
    const duplicateBtn = screen.getByTestId('duplicate-btn');

    fireEvent.click(editBtn);
    fireEvent.click(duplicateBtn);

    expect(onDuplicateHandler).toHaveBeenCalled();
    expect(rnaEditorExpanded).toMatchSnapshot();
  });

  it.each([true, false])(
    'selects the preset root when compact view is %s',
    (isCompactView) => {
      useIsCompactViewMock.mockReturnValue(isCompactView);
      const store = configureAppStore({
        rnaBuilder: {
          activePreset: {
            name: 'Preset',
            nameInList: 'Preset',
          },
          activeRnaBuilderItem: MonomerGroups.SUGARS,
          groupItemValidations: {
            [MonomerGroups.BASES]: [],
            [MonomerGroups.SUGARS]: [],
            [MonomerGroups.PHOSPHATES]: [],
          },
          isEditMode: true,
        },
      });

      render(
        <ThemeProvider theme={testTheme}>
          <StoreProvider store={store}>
            <RnaEditorExpanded isEditMode onDuplicate={EmptyFunction} />
          </StoreProvider>
        </ThemeProvider>,
      );

      fireEvent.click(screen.getByTestId('name-your-structure-editbox'));

      expect(store.getState().rnaBuilder.activeRnaBuilderItem).toBe(
        RnaBuilderPresetsItem.Presets,
      );
    },
  );

  it('shows "Not selected" for an empty phosphate slot in sequence edit mode', () => {
    useIsCompactViewMock.mockReturnValue(false);

    render(
      withThemeAndStoreProvider(
        <RnaEditorExpanded isEditMode onDuplicate={EmptyFunction} />,
        {
          editor: {
            editor: {
              isSequenceEditInRNABuilderMode: true,
              events: mockEditorEvents,
            },
          },
          rnaBuilder: {
            activePreset: {},
            sequenceSelectionName: '1 nucleoside',
            sequenceSelection: [
              {
                type: Entities.Nucleoside,
                sugarLabel: 'R',
                baseLabel: 'A',
                nodeIndexOverall: 0,
                hasR1Connection: false,
                hasAntisense: false,
                isNucleosideConnectedAndSelectedWithPhosphate: false,
              },
            ],
            presetsDefault: [],
            presetsCustom: [],
          },
        },
      ),
    );

    expect(
      within(screen.getByTestId('rna-builder-slot--phosphate')).getByText(
        'Not selected',
      ),
    ).toBeInTheDocument();
  });

  it('should not enable the Update button when re-entering edit mode without picking a new monomer', async () => {
    const sequenceSelection = [
      {
        type: Entities.Nucleotide,
        baseLabel: 'A',
        sugarLabel: 'R',
        phosphateLabel: 'P',
        nodeIndexOverall: 0,
        hasR1Connection: false,
      },
    ];
    const monomerA = { label: 'A' } as MonomerOrAmbiguousType;
    const monomerB = { label: 'B' } as MonomerOrAmbiguousType;

    const store = configureAppStore({
      editor: {
        editor: {
          isSequenceEditInRNABuilderMode: true,
          events: mockEditorEvents,
        },
      },
      rnaBuilder: {
        activePreset: {},
        sequenceSelectionName: '1 nucleotide',
        sequenceSelection,
        presetsDefault: [],
        presetsCustom: [],
        activeRnaBuilderItem: MonomerGroups.BASES,
        activePresetMonomerGroup: {
          groupName: MonomerGroups.BASES,
          groupItem: monomerA,
        },
      },
    });

    const tree = (isEditMode: boolean) => (
      <ThemeProvider theme={testTheme}>
        <StoreProvider store={store}>
          <RnaEditorExpanded
            isEditMode={isEditMode}
            onDuplicate={EmptyFunction}
          />
        </StoreProvider>
      </ThemeProvider>
    );

    const { rerender } = render(tree(true));

    // No monomer picked yet in this edit session: Update stays disabled.
    expect(screen.getByTestId('save-btn')).toBeDisabled();

    // User picks a monomer: Update becomes enabled.
    act(() => {
      store.dispatch(
        setActivePresetMonomerGroup({
          groupName: MonomerGroups.BASES,
          groupItem: monomerB,
        }),
      );
    });
    rerender(tree(true));
    expect(screen.getByTestId('save-btn')).not.toBeDisabled();

    // User cancels (edit mode turns off) without the stale redux monomer
    // group being reset, then re-enters edit mode on a fresh selection.
    rerender(tree(false));
    act(() => {
      store.dispatch(setActiveRnaBuilderItem(MonomerGroups.BASES));
    });
    rerender(tree(true));

    // Re-entering edit mode must start a fresh session: Update stays
    // disabled until a monomer is actually picked again.
    expect(screen.getByTestId('save-btn')).toBeDisabled();
  });

  it('merges a picked monomer into the preset name in preset edit mode', () => {
    const sugar = { label: 'R' } as MonomerOrAmbiguousType;

    const store = configureAppStore({
      rnaBuilder: {
        activePreset: {},
        presetsDefault: [],
        presetsCustom: [],
        activeRnaBuilderItem: MonomerGroups.SUGARS,
      },
    });

    const tree = (
      <ThemeProvider theme={testTheme}>
        <StoreProvider store={store}>
          <RnaEditorExpanded isEditMode onDuplicate={EmptyFunction} />
        </StoreProvider>
      </ThemeProvider>
    );

    const { rerender } = render(tree);

    const nameInput = screen.getByTestId(
      'name-your-structure-editbox',
    ) as HTMLInputElement;
    // No monomer picked yet: the preset name is still empty.
    expect(nameInput.value).toBe('');

    // Picking a sugar in preset edit mode must fold it into the local preset
    // copy and recompute the full name during render (previously done via an
    // effect reacting to the redux monomer selection).
    act(() => {
      store.dispatch(
        setActivePresetMonomerGroup({
          groupName: MonomerGroups.SUGARS,
          groupItem: sugar,
        }),
      );
    });
    rerender(tree);

    expect(
      (screen.getByTestId('name-your-structure-editbox') as HTMLInputElement)
        .value,
    ).toBe('R');
  });
});

describe('RNA Builder successful update selection', () => {
  it.each([false, true])(
    'preserves canvas selection and clears form state (confirmation: %s)',
    (confirm) => {
      const modify = vi.fn();
      const leaveBuilder = vi.fn();
      const leaveEdit = vi.fn();
      const sequenceSelection: LabeledNodesWithPositionInSequence[] =
        Array.from({ length: confirm ? 2 : 1 }, (_, index) => ({
          type: Entities.Nucleotide,
          baseLabel: 'C',
          sugarLabel: 'R',
          phosphateLabel: 'P',
          nodeIndexOverall: index,
          strandType: STRAND_TYPE.SENSE,
          hasR1Connection: index > 0,
        }));
      const store = configureAppStore({
        editor: {
          editor: {
            isSequenceEditInRNABuilderMode: true,
            mode: {
              modeName: 'sequence-layout-mode',
              turnOffEditMode: leaveEdit,
            },
            events: {
              ...mockEditorEvents,
              modifySequenceInRnaBuilder: { dispatch: modify },
              turnOffSequenceEditInRNABuilderMode: { dispatch: leaveBuilder },
            },
          },
        },
        rnaBuilder: {
          activePreset: {},
          presetsDefault: [],
          presetsCustom: [],
          sequenceSelectionName: confirm ? '2 nucleotides' : '1 nucleotide',
          sequenceSelection,
        },
      });
      const tree = (modal = false) => (
        <ThemeProvider theme={testTheme}>
          <StoreProvider store={store}>
            {modal ? (
              <UpdateSequenceInRNABuilder isModalOpen onClose={vi.fn()} />
            ) : (
              <RnaEditorExpanded isEditMode onDuplicate={EmptyFunction} />
            )}
          </StoreProvider>
        </ThemeProvider>
      );
      const { rerender } = render(tree());
      act(() => {
        store.dispatch(
          setActivePresetMonomerGroup({
            groupName: MonomerGroups.BASES,
            groupItem: { label: 'G' } as MonomerOrAmbiguousType,
          }),
        );
        // The monomer picker also updates the sequence selection in the store.
        store.dispatch(
          setSequenceSelection(
            sequenceSelection.map((node) => ({ ...node, baseLabel: 'G' })),
          ),
        );
      });
      fireEvent.click(screen.getByTestId('save-btn'));
      if (confirm) {
        expect(modify).not.toHaveBeenCalled();
        expect(store.getState().modal).toEqual(
          expect.objectContaining({ isOpen: true }),
        );
        rerender(tree(true));
        fireEvent.click(screen.getByTestId('update-sequence-yes-button'));
      }
      expect(modify).toHaveBeenCalledTimes(1);
      expect(modify.mock.calls[0][0]).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ baseLabel: 'G', nodeIndexOverall: 0 }),
        ]),
      );
      expect(leaveBuilder).toHaveBeenCalledWith(false);
      expect(leaveEdit).toHaveBeenCalledWith(false);
      expect(store.getState().rnaBuilder.sequenceSelection).toEqual([]);
      expect(store.getState().rnaBuilder.isEditMode).toBe(false);
    },
  );
});
