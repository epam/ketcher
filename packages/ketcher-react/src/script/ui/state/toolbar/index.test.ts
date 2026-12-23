import { type Mock } from 'vitest';
import toolbarReducer, {
  addAtoms,
  initResize,
  removeResizeListener,
} from './index';
import type { ClearVisibleAction, ToolbarResizeState } from './types';

vi.mock('../../action/tools', () => ({
  __esModule: true,
  default: {},
}));

type ResizeState = {
  editor: null | {
    render: {
      update: Mock<() => void>;
    };
  };
  actionState?: {
    activeTool: string;
  };
};

type ClearVisibleAction = {
  type: 'CLEAR_VISIBLE';
  data: string;
};

describe('ADD_ATOMS', () => {
  it.each(['cl', 'na'])(
    'does not add the basic or already frequent atom %s',
    (label) => {
      const state = {
        freqAtoms: ['Na'],
        currentAtom: 1,
        opened: null,
        openedVersion: 0,
        visibleTools: {},
      };

      expect(toolbarReducer(state, addAtoms(label))).toMatchObject({
        freqAtoms: ['Na'],
        currentAtom: 1,
      });
    },
  );

  it('adds a new atom and wraps the insertion index', () => {
    const state = {
      freqAtoms: ['Na', 'Mg', 'Al', 'Si', 'K', 'Ca', 'Fe'],
      currentAtom: 6,
      opened: null,
      openedVersion: 0,
      visibleTools: {},
    };

    expect(toolbarReducer(state, addAtoms('zn'))).toMatchObject({
      freqAtoms: ['Na', 'Mg', 'Al', 'Si', 'K', 'Ca', 'Zn'],
      currentAtom: 0,
    });
  });
});

describe('OPENED and UPDATE', () => {
  it('ignores an update scheduled before the menu was opened', () => {
    const openedState = toolbarReducer(undefined, {
      type: 'OPENED',
      data: { menuName: 'reaction-mapping-tools', isSelected: true },
    });

    const updatedState = toolbarReducer(openedState, {
      type: 'UPDATE',
      openedVersion: 0,
    });

    expect(updatedState.opened).toBe('reaction-mapping-tools');
  });

  it('closes the menu for an update scheduled after it was opened', () => {
    const openedState = toolbarReducer(undefined, {
      type: 'OPENED',
      data: { menuName: 'reaction-mapping-tools', isSelected: true },
    });

    const updatedState = toolbarReducer(openedState, {
      type: 'UPDATE',
      openedVersion: openedState.openedVersion,
    });

    expect(updatedState.opened).toBeNull();
  });
});

describe('initResize', () => {
  afterEach(() => {
    removeResizeListener();
  });

  // Regression test for https://github.com/epam/ketcher/issues/4218:
  // the resize handler ran before the editor was set in the store and threw
  // "Cannot read properties of null (reading 'render')".
  it('should not throw when a resize event fires before state.editor is set', () => {
    const dispatch = vi.fn<(action: ClearVisibleAction) => void>();
    const getState = vi.fn<() => ResizeState>(() => ({ editor: null }));

    initResize()(dispatch, getState);

    expect(() => globalThis.dispatchEvent(new Event('resize'))).not.toThrow();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('should update the editor render and clear the active tool on resize', () => {
    const update = vi.fn<() => void>();
    const dispatch = vi.fn<(action: ClearVisibleAction) => void>();
    const getState = vi.fn<() => ResizeState>(() => ({
      editor: { render: { update } },
      actionState: { activeTool: { tool: 'select' } },
    }));

    initResize()(dispatch, getState);
    globalThis.dispatchEvent(new Event('resize'));

    expect(update).toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({
      type: 'CLEAR_VISIBLE',
      data: { tool: 'select' },
    });
  });

  it('should stop reacting to resize after removeResizeListener is called', () => {
    const update = vi.fn<() => void>();
    const dispatch = vi.fn<(action: ClearVisibleAction) => void>();
    const getState = vi.fn<() => ResizeState>(() => ({
      editor: { render: { update } },
      actionState: { activeTool: { tool: 'select' } },
    }));

    initResize()(dispatch, getState);
    removeResizeListener();
    globalThis.dispatchEvent(new Event('resize'));

    expect(update).not.toHaveBeenCalled();
  });
});
