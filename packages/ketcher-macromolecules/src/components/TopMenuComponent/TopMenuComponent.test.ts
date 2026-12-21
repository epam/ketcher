import { getUndoRedoDisabledState } from './TopMenuComponent';

describe('getUndoRedoDisabledState', () => {
  it('disables both actions for an empty history', () => {
    const historySnapshot = {
      historyPointer: 0,
      historyStackLength: 0,
    };

    expect(getUndoRedoDisabledState(historySnapshot, false)).toEqual({
      undo: true,
      redo: true,
    });
  });

  it('disables undo and enables redo after undoing the only action', () => {
    const historySnapshot = {
      historyPointer: 0,
      historyStackLength: 1,
    };

    expect(getUndoRedoDisabledState(historySnapshot, false)).toEqual({
      undo: true,
      redo: false,
    });
  });

  it('uses menu-wide disablement for both actions', () => {
    const historySnapshot = {
      historyPointer: 1,
      historyStackLength: 1,
    };

    expect(getUndoRedoDisabledState(historySnapshot, true)).toEqual({
      undo: true,
      redo: true,
    });
  });
});
