import { CoreEditor, EditorHistory } from 'application/editor';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../helpers/dom';
import { Command } from 'domain/entities/Command';
import { EditorHistoryAction } from 'application/editor/EditorHistoryAction';
import { Action } from 'application/editor/actions/action';

describe('EditorHistory', () => {
  let canvas;
  let editor: CoreEditor;
  let history: EditorHistory;
  beforeEach(() => {
    canvas = createPolymerEditorCanvas();
    editor = new CoreEditor({
      theme: {},
      canvas,
      renderersContainer: createRenderersManager(),
    });
    history = EditorHistory.getInstance(editor);
  });

  afterEach(() => {
    history.destroy();
  });

  it('should be a singletone', () => {
    const historyInstance2 = EditorHistory.getInstance(editor);
    expect(history).toBe(historyInstance2);
  });

  it('should create another instance after destroy', () => {
    history.destroy();
    const historyInstance2 = EditorHistory.getInstance(editor);
    expect(history).not.toBe(historyInstance2);
  });

  it('keeps histories scoped to their editor', () => {
    const otherHistory = EditorHistory.getInstance({} as CoreEditor);
    expect(otherHistory).not.toBe(history);
    expect(EditorHistory.getInstance(editor)).toBe(history);
    otherHistory.destroy();
  });

  it('should add commands into history stack', () => {
    history.update(new Command());
    history.update(new Command());
    expect(history.historyStack.length).toEqual(2);
  });

  it('returns the previous command only for command history entries', () => {
    const command = new Command();
    history.update(command);
    expect(history.previousCommand).toBe(command);

    const stack = vi.spyOn(history, 'historyStack', 'get');
    vi.spyOn(history, 'historyPointer', 'get').mockReturnValue(1);

    stack.mockReturnValue([
      new EditorHistoryAction(
        () => {},
        () => {},
        command,
      ),
    ]);
    expect(history.previousCommand).toBe(command);
    stack.mockReturnValue([
      new EditorHistoryAction(
        () => {},
        () => {},
      ),
    ]);
    expect(history.previousCommand).toBeUndefined();
    stack.mockReturnValue([new Action()]);
    expect(history.previousCommand).toBeUndefined();
    stack.mockReturnValue([]);
    expect(history.previousCommand).toBeUndefined();
  });

  it('should move pointer when undo/redo methods called', () => {
    history.update(new Command());
    history.update(new Command());
    expect(history.historyPointer).toEqual(2);
    history.redo();
    expect(history.historyPointer).toEqual(2);
    history.undo();
    expect(history.historyPointer).toEqual(1);
    history.undo();
    expect(history.historyPointer).toEqual(0);
    history.undo();
    expect(history.historyPointer).toEqual(0);
    history.redo();
    expect(history.historyPointer).toEqual(1);
  });

  it('notifies layout subscribers after restoring the mode on undo and redo', () => {
    editor.events.selectMode.dispatch('flex-layout-mode');
    editor.events.selectMode.dispatch('snake-layout-mode');
    const observedModes: string[] = [];
    const onLayoutModeChange = (modeName: string) => {
      observedModes.push(editor.mode.modeName);
      expect(editor.mode.modeName).toBe(modeName);
    };
    editor.events.layoutModeChange.add(onLayoutModeChange);

    try {
      history.undo();
      expect(editor.mode.modeName).toBe('flex-layout-mode');
      history.redo();
      expect(editor.mode.modeName).toBe('snake-layout-mode');
      expect(observedModes).toEqual(['flex-layout-mode', 'snake-layout-mode']);
    } finally {
      editor.events.layoutModeChange.remove(onLayoutModeChange);
    }
  });

  it('returns a stable snapshot until the history changes', () => {
    const initialSnapshot = history.getSnapshot();

    expect(history.getSnapshot()).toBe(initialSnapshot);

    history.update(new Command());

    const updatedSnapshot = history.getSnapshot();
    expect(updatedSnapshot).not.toBe(initialSnapshot);
    expect(updatedSnapshot).toEqual({
      historyPointer: 1,
      historyStackLength: 1,
    });
    expect(history.getSnapshot()).toBe(updatedSnapshot);
  });

  it('notifies subscribers on model changes and supports unsubscribing', () => {
    let callCount = 0;
    const unsubscribe = history.subscribe(() => {
      callCount += 1;
    });

    editor.events.modelChange.dispatch();
    expect(callCount).toBe(1);

    unsubscribe();
    editor.events.modelChange.dispatch();
    expect(callCount).toBe(1);
  });

  it('should have stack maximum size equal 32 commands', () => {
    for (let i = 0; i < 40; i++) {
      history.update(new Command());
    }
    expect(history.historyStack.length).toEqual(32);
    expect(history.historyPointer).toEqual(32);
  });
});
