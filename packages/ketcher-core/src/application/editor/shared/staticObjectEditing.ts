import type { CoreEditor } from 'application/editor/Editor';
import { EditorHistory } from 'application/editor/EditorHistory';
import type { Command } from 'domain/entities/Command';
import type { CoreStaticObject } from 'domain/entities/CoreStaticObject';
import type { Vec2 } from 'domain/entities/vec2';
import { resolveTextEdit } from 'domain/staticObjects/text';
import { SettingsManager } from 'utilities';

export function getSavedMacroSelectionToolName(): string {
  const savedSelectionTool = SettingsManager.getSelectionTool('macro');

  return savedSelectionTool?.opts
    ? `select-${savedSelectionTool.opts}`
    : 'select-rectangle';
}

export function returnToSelectionTool(editor: CoreEditor) {
  editor.events.selectTool.dispatch([getSavedMacroSelectionToolName()]);
}

export function commitStaticObjectCommand(
  editor: CoreEditor,
  command: Command,
) {
  editor.renderersContainer.update(command);
  EditorHistory.getInstance(editor).update(command);
  returnToSelectionTool(editor);
}

export function editStaticText(
  editor: CoreEditor,
  textObject: CoreStaticObject | null,
  position: Vec2,
) {
  const previousContent =
    textObject?.content.type === 'text' ? textObject.content : null;

  editor.events.openTextEditor.dispatch({
    initialContent: previousContent?.content ?? '',
    onApply: (nextContent: string) => {
      const manager = editor.drawingEntitiesManager;
      const resolution = resolveTextEdit({
        isNew: !textObject,
        originalContent: previousContent?.content ?? '',
        nextContent,
      });

      if (resolution === 'create') {
        commitStaticObjectCommand(
          editor,
          manager.addStaticObject({
            type: 'text',
            content: nextContent,
            position,
            pos: [position, position, position, position],
          }),
        );
      } else if (resolution === 'delete' && textObject) {
        commitStaticObjectCommand(
          editor,
          manager.deleteStaticObject(textObject),
        );
      } else if (resolution === 'update' && textObject && previousContent) {
        commitStaticObjectCommand(
          editor,
          manager.updateStaticObjectContent(textObject, previousContent, {
            ...previousContent,
            content: nextContent,
          }),
        );
      }
    },
  });
}
