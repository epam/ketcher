import { vi } from 'vitest';

import {
  Bond,
  ketcherProvider,
  notifyRenderComplete,
  resetEditorInstance,
  setEditorInstance,
  type CoreEditor,
} from 'ketcher-core';
import { Subscription } from 'subscription';
import Editor from './Editor';

vi.mock('paper', () => ({ default: { setup: vi.fn() } }));

type MockBond = {
  begin: number;
  end: number;
  hb1: number;
  hb2: number;
  type: number;
  stereo: number;
};

type MockHalfBond = {
  bid: number;
};

type MockAtom = {
  sgs: Set<number>;
  attachmentPoints: null;
  rglabel: number | null;
  neighbors: number[];
  label: string;
  fragment: number;
};

const getIsMonomerCreationWizardEnabled = (editor: Editor): boolean => {
  return Reflect.get(
    Editor.prototype,
    'isMonomerCreationWizardEnabled',
    editor,
  );
};

const getTerminalRGroupAtoms = (editor: Editor) => {
  return Reflect.get(editor, 'terminalRGroupAtoms');
};

const createMockEditorForRGroupBond = (
  bondType: number = Bond.PATTERN.TYPE.SINGLE,
  bondStereo: number = Bond.PATTERN.STEREO.NONE,
  terminalRGroupNeighborHalfBondId = 10,
  selectionAtoms: number[] | null = [0, 1],
) => {
  const atomMap = new Map<number, MockAtom>([
    [
      0,
      {
        sgs: new Set(),
        attachmentPoints: null,
        rglabel: 1,
        neighbors: [terminalRGroupNeighborHalfBondId],
        label: 'R#',
        fragment: 0,
      },
    ],
    [
      1,
      {
        sgs: new Set(),
        attachmentPoints: null,
        rglabel: null,
        neighbors: [20],
        label: 'C',
        fragment: 0,
      },
    ],
  ]);

  const bondMap = new Map<number, MockBond>([
    [
      0,
      {
        begin: 0,
        end: 1,
        hb1: 10,
        hb2: 20,
        type: bondType,
        stereo: bondStereo,
      },
    ],
  ]);

  const halfBondMap = new Map<number, MockHalfBond>([
    [10, { bid: 0 }],
    [20, { bid: 0 }],
  ]);

  const currentStruct = {
    atoms: {
      get: (atomId: number) => atomMap.get(atomId),
      keys: () => atomMap.keys(),
    },
    bonds: {
      filter: (
        predicate: (bondId: number, bond: MockBond) => boolean,
      ): MockBond[] =>
        Array.from(bondMap.entries())
          .filter(([bondId, bond]) => predicate(bondId, bond))
          .map(([, bond]) => bond),
      find: (predicate: (bondId: number, bond: MockBond) => boolean) => {
        for (const [bondId, bond] of bondMap.entries()) {
          if (predicate(bondId, bond)) {
            return bondId;
          }
        }

        return null;
      },
      get: (bondId: number) => bondMap.get(bondId),
    },
    halfBonds: {
      get: (halfBondId: number) => halfBondMap.get(halfBondId),
    },
    rgroups: {
      some: () => false,
    },
  };

  const editor = {
    terminalRGroupAtoms: [] as number[],
    potentialLeavingAtomsForAutoAssignment: [],
    potentialLeavingAtomsForManualAssignment: [],
    isMonomerCreationWizardActive: false,
    struct: () => currentStruct,
    selection: () =>
      selectionAtoms === null ? null : { atoms: [...selectionAtoms] },
  } as unknown as Editor;

  return editor;
};

describe('Editor.isMonomerCreationWizardEnabled', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'dispatchEvent').mockImplementation(() => true);
    setEditorInstance({} as unknown as CoreEditor);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetEditorInstance();
  });

  it('disables monomer creation when the macromolecules editor is unavailable', () => {
    resetEditorInstance();
    const editor = createMockEditorForRGroupBond(
      Bond.PATTERN.TYPE.SINGLE,
      Bond.PATTERN.STEREO.UP,
    );

    expect(getIsMonomerCreationWizardEnabled(editor)).toBe(false);
  });

  it('disables monomer creation for explicit R-group with non-compliant bond stereo', () => {
    const editor = createMockEditorForRGroupBond(
      Bond.PATTERN.TYPE.SINGLE,
      Bond.PATTERN.STEREO.EITHER,
    );

    const isEnabled = getIsMonomerCreationWizardEnabled(editor);

    expect(isEnabled).toBe(false);
    expect(getTerminalRGroupAtoms(editor).length).toBe(0);
  });

  it('disables monomer creation for explicit R-group with non-SINGLE bond type', () => {
    const editor = createMockEditorForRGroupBond(
      Bond.PATTERN.TYPE.DOUBLE,
      Bond.PATTERN.STEREO.NONE,
    );

    const isEnabled = getIsMonomerCreationWizardEnabled(editor);

    expect(isEnabled).toBe(false);
    expect(getTerminalRGroupAtoms(editor).length).toBe(0);
  });

  it('keeps monomer creation enabled for explicit R-group with allowed bond stereo', () => {
    const editor = createMockEditorForRGroupBond(
      Bond.PATTERN.TYPE.SINGLE,
      Bond.PATTERN.STEREO.UP,
    );

    const isEnabled = getIsMonomerCreationWizardEnabled(editor);

    expect(isEnabled).toBe(true);
    const terminalRGroupAtoms = getTerminalRGroupAtoms(editor);
    expect(terminalRGroupAtoms.length).toBe(1);
    expect(terminalRGroupAtoms[0][0]).toBe(0);
  });

  it.each([Bond.PATTERN.STEREO.NONE, Bond.PATTERN.STEREO.DOWN])(
    'keeps monomer creation enabled for explicit R-group with allowed bond stereo %s',
    (allowedStereo) => {
      const editor = createMockEditorForRGroupBond(
        Bond.PATTERN.TYPE.SINGLE,
        allowedStereo,
      );

      const isEnabled = getIsMonomerCreationWizardEnabled(editor);

      expect(isEnabled).toBe(true);
      const terminalRGroupAtoms = getTerminalRGroupAtoms(editor);
      expect(terminalRGroupAtoms.length).toBe(1);
      expect(terminalRGroupAtoms[0][0]).toBe(0);
    },
  );

  it('disables monomer creation for terminal R-group atom without matching bond', () => {
    const editor = createMockEditorForRGroupBond(
      Bond.PATTERN.TYPE.SINGLE,
      Bond.PATTERN.STEREO.NONE,
      999,
    );

    const isEnabled = getIsMonomerCreationWizardEnabled(editor);

    expect(isEnabled).toBe(false);
    expect(getTerminalRGroupAtoms(editor).length).toBe(0);
  });

  it('uses whole-structure atoms when selection is null', () => {
    const editor = createMockEditorForRGroupBond(
      Bond.PATTERN.TYPE.SINGLE,
      Bond.PATTERN.STEREO.NONE,
      10,
      null,
    );

    const isEnabled = getIsMonomerCreationWizardEnabled(editor);

    expect(isEnabled).toBe(true);
    const terminalRGroupAtoms = getTerminalRGroupAtoms(editor);
    expect(terminalRGroupAtoms.length).toBe(1);
    expect(terminalRGroupAtoms[0][0]).toBe(0);
  });

  it('does not open the wizard when the macromolecules editor is unavailable', () => {
    resetEditorInstance();
    const editor = Object.create(Editor.prototype) as Editor;

    expect(() => editor.openMonomerCreationWizard()).not.toThrow();
  });

  describe('openMonomerCreationWizardWhenLibraryLoaded', () => {
    const setUp = () => {
      let resolveLoad!: () => void;
      const libraryLoad = new Promise<void>((resolve) => {
        resolveLoad = resolve;
      });
      const coreEditor = {
        ensureDefaultMonomersLibraryLoaded: vi.fn(() => libraryLoad),
      };
      setEditorInstance(coreEditor as unknown as CoreEditor);
      const editor = Object.create(Editor.prototype) as Editor;
      let isWizardActive = false;
      Object.defineProperty(editor, 'isMonomerCreationWizardEnabled', {
        get: () => !isWizardActive,
      });
      const openMonomerCreationWizard = vi.fn(() => {
        isWizardActive = true;
      });
      editor.openMonomerCreationWizard = openMonomerCreationWizard;
      return {
        editor,
        openMonomerCreationWizard,
        resolveLoad,
      };
    };

    afterEach(() => {
      globalThis.isPolymerEditorTurnedOn = false;
      resetEditorInstance();
    });

    it('opens the wizard only after the default monomers library has loaded', async () => {
      const { editor, openMonomerCreationWizard, resolveLoad } = setUp();

      const opening = editor.openMonomerCreationWizardWhenLibraryLoaded();
      await Promise.resolve();
      expect(openMonomerCreationWizard).not.toHaveBeenCalled();

      resolveLoad();
      await opening;
      expect(openMonomerCreationWizard).toHaveBeenCalledTimes(1);
    });

    it('opens the wizard once when it is requested twice during the load', async () => {
      const { editor, openMonomerCreationWizard, resolveLoad } = setUp();

      const openings = [
        editor.openMonomerCreationWizardWhenLibraryLoaded(),
        editor.openMonomerCreationWizardWhenLibraryLoaded(),
      ];
      resolveLoad();
      await Promise.all(openings);

      expect(openMonomerCreationWizard).toHaveBeenCalledTimes(1);
    });

    it('does not open the wizard when macromolecules mode is turned on during the load', async () => {
      const { editor, openMonomerCreationWizard, resolveLoad } = setUp();

      const opening = editor.openMonomerCreationWizardWhenLibraryLoaded();
      globalThis.isPolymerEditorTurnedOn = true;
      resolveLoad();
      await opening;

      expect(openMonomerCreationWizard).not.toHaveBeenCalled();
    });
  });
});

describe('Editor.hover', () => {
  describe('S-group render completion', () => {
    const onRenderComplete = vi.fn();

    beforeEach(() => {
      vi.useFakeTimers();
      notifyRenderComplete.cancel();
      window.addEventListener('renderComplete', onRenderComplete);
    });

    afterEach(() => {
      window.removeEventListener('renderComplete', onRenderComplete);
      notifyRenderComplete.cancel();
      vi.useRealTimers();
    });

    it.each([
      { map: 'sgroupData' as const, type: 'DAT' },
      { map: 'sgroups' as const, type: 'DAT' },
      { map: 'sgroups' as const, type: 'SRU' },
    ])('notifies after highlighting $map of type $type', ({ map, type }) => {
      const group = { item: { type }, setHover: vi.fn() };
      const data = { setHover: vi.fn() };
      const render = {
        ctab: {
          sgroups: new Map([[1, group]]),
          sgroupData: new Map([[1, data]]),
        },
      };
      const editor = Object.create(Editor.prototype) as Editor;
      Reflect.set(editor, '_tool', {});
      Reflect.set(editor, 'render', render);

      editor.hover({ map, id: 1 });
      expect(group.setHover).toHaveBeenCalledWith(true, render);
      if (type === 'DAT') {
        expect(data.setHover).toHaveBeenCalledWith(true, render);
      }
      expect(onRenderComplete).not.toHaveBeenCalled();

      vi.advanceTimersByTime(250);
      expect(onRenderComplete).toHaveBeenCalledTimes(1);

      editor.hover({ map, id: 1 });
      vi.advanceTimersByTime(250);
      expect(onRenderComplete).toHaveBeenCalledTimes(1);
    });

    it('does not notify for an unrelated hover', () => {
      const render = {
        ctab: { atoms: new Map([[1, { setHover: vi.fn() }]]) },
      };
      const editor = Object.create(Editor.prototype) as Editor;
      Reflect.set(editor, '_tool', {});
      Reflect.set(editor, 'render', render);

      editor.hover({ map: 'atoms', id: 1 });
      vi.advanceTimersByTime(250);

      expect(onRenderComplete).not.toHaveBeenCalled();
    });
  });

  it('clears merged hover even when the renderers produce no combined outline', () => {
    const groupRenderer = { setHover: vi.fn() };
    const tool = {};
    const render = {
      ctab: {
        sgroups: new Map([[1, groupRenderer]]),
      },
    };
    const editor = Object.create(Editor.prototype) as Editor;
    Reflect.set(editor, '_tool', tool);
    Reflect.set(editor, 'render', render);
    Reflect.set(editor, 'event', { showInfo: new Subscription() });
    const target = {
      map: 'merge' as const,
      id: 'merged-group',
      items: { sgroups: [1] },
    };

    editor.hover(target);
    editor.hover(null);

    expect(groupRenderer.setHover.mock.calls).toEqual([
      [true, render, false],
      [false, render, false],
    ]);
    expect(Reflect.get(tool, 'ci')).toBeUndefined();
  });

  it('forwards Attachment Group hover to its renderer', () => {
    const attachmentGroupRenderer = {
      setHover: vi.fn(),
    };
    const tool = {};
    const render = {
      ctab: {
        attachmentGroups: new Map([[7, attachmentGroupRenderer]]),
      },
    };
    const editor = Object.create(Editor.prototype) as Editor;

    Reflect.set(editor, '_tool', tool);
    Reflect.set(editor, 'render', render);

    editor.hover({ map: 'attachmentGroups', id: 7 });

    expect(attachmentGroupRenderer.setHover).toHaveBeenCalledWith(true, render);
    expect(Reflect.get(tool, 'ci')).toEqual({
      map: 'attachmentGroups',
      id: 7,
    });
  });
});

describe('Editor.options', () => {
  const ketcherId = 'editor-options-test';

  // The editor is given the document itself as its client area, like in
  // rotate-controller.test.ts.
  const createEditor = () =>
    new Editor(ketcherId, document as unknown as HTMLElement, {
      bondThickness: 2,
      bondSpacing: 15,
    });

  beforeEach(() => {
    vi.useFakeTimers();
    ketcherProvider.addKetcherInstance({
      id: ketcherId,
      changeEvent: new Subscription(),
    } as never);
  });

  afterEach(() => {
    try {
      // Deferred renders can queue a notification of their own.
      vi.runOnlyPendingTimers();
    } finally {
      notifyRenderComplete.cancel();
      vi.useRealTimers();
      ketcherProvider.removeKetcherInstance(ketcherId);
    }
  });

  it('keeps the current settings when an unrelated option is applied', () => {
    const editor = createEditor();
    const { bondThickness, bondSpacingInPx } = editor.options();

    const options = editor.options({ showAtomIds: true });

    expect(options.bondThickness).toBe(bondThickness);
    expect(options.bondSpacingInPx).toBe(bondSpacingInPx);
    expect(options.showAtomIds).toBe(true);
  });

  it('keeps the current settings when view-only mode is switched', () => {
    const editor = createEditor();
    const { bondThickness, bondSpacingInPx } = editor.options();

    const options = editor.options({ viewOnlyMode: true });

    expect(options.viewOnlyMode).toBe(true);
    expect(options.bondThickness).toBe(bondThickness);
    expect(options.bondSpacingInPx).toBe(bondSpacingInPx);
  });

  it('applies an option that is passed explicitly', () => {
    const editor = createEditor();

    const options = editor.options({ bondThickness: 5 });

    expect(options.bondThickness).toBe(5);
  });

  it('recomputes the derived values when the settings change the scale', () => {
    const editor = createEditor();
    const { lineWidth, atomSelectionPlateRadius } = editor.options();

    const options = editor.options({
      bondLength: 80,
      bondLengthUnit: 'px',
      fontsz: 26,
      fontszUnit: 'px',
    });

    expect(options.microModeScale).toBe(80);
    expect(options.lineWidth).toBe(4);
    expect(options.lineWidth).not.toBe(lineWidth);
    expect(options.atomSelectionPlateRadius).toBe(26);
    expect(options.atomSelectionPlateRadius).not.toBe(atomSelectionPlateRadius);
  });

  it('keeps the values applied through setOptions', () => {
    const editor = createEditor();
    editor.setOptions(JSON.stringify({ bondThickness: 4 }));

    const options = editor.options({ showAtomIds: true });

    expect(options.bondThickness).toBe(4);
  });

  it('preserves the zoom level across the render rebuild', () => {
    const editor = createEditor();
    editor.zoom(2);

    const options = editor.options({ showAtomIds: true });

    expect(options.zoom).toBe(2);
  });
});
