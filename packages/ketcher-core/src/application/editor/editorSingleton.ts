import type { CoreEditor } from './Editor';

let editorInstance: CoreEditor | undefined;
const editorInstances = new Map<string, CoreEditor>();

/* eslint-disable no-redeclare -- TypeScript overloads share one implementation. */
export function provideEditorInstance(): CoreEditor;
export function provideEditorInstance(
  ketcherId: string | undefined,
): CoreEditor | undefined;
export function provideEditorInstance(
  ketcherId?: string,
): CoreEditor | undefined {
  return ketcherId === undefined
    ? editorInstance
    : editorInstances.get(ketcherId);
}
/* eslint-enable no-redeclare */

export function setEditorInstance(editor: CoreEditor): void {
  editorInstance = editor;
  if (editor.ketcherId !== undefined) {
    editorInstances.set(editor.ketcherId, editor);
  }
}

export function resetEditorInstance(editor?: CoreEditor): void {
  if (!editor) {
    editorInstance = undefined;
    editorInstances.clear();
    return;
  }
  if (
    editor.ketcherId !== undefined &&
    editorInstances.get(editor.ketcherId) === editor
  ) {
    editorInstances.delete(editor.ketcherId);
  }
  if (editorInstance === editor) editorInstance = undefined;
}
