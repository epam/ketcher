import type { CoreEditor } from 'application/editor/Editor';
import { EditorHistory } from 'application/editor/EditorHistory';
import type { Tool } from 'application/editor/tools/Tool';
import { Coordinates } from 'application/editor/shared/coordinates';
import { TextRenderer } from 'application/render/renderers/TextRenderer';
import type { Text } from 'domain/entities/CoreText';
import type { Vec2 } from 'domain/entities/vec2';

export interface TextEditorRequest {
  content: string;
  onSubmit: (content: string) => void;
  onCancel?: () => void;
}

function applyTextChange(editor: CoreEditor, content: string, text: Text) {
  if (content === text.content) {
    return;
  }

  const command = content
    ? editor.drawingEntitiesManager.updateText(text, content)
    : editor.drawingEntitiesManager.deleteText(text);

  editor.renderersContainer.update(command);
  EditorHistory.getInstance(editor).update(command);
}

export function editTextInEditor(editor: CoreEditor, text: Text) {
  const request: TextEditorRequest = {
    content: text.content,
    onSubmit: (content) => applyTextChange(editor, content, text),
  };

  editor.exitSequenceEditMode();
  editor.events.openTextEditor.dispatch(request);
}

function createTextInEditor(editor: CoreEditor, position: Vec2) {
  const request: TextEditorRequest = {
    content: '',
    onSubmit: (content) => {
      if (content) {
        const command = editor.drawingEntitiesManager.addText(
          content,
          position,
        );

        editor.renderersContainer.update(command);
        EditorHistory.getInstance(editor).update(command);
      }

      editor.events.selectSelectionTool.dispatch();
    },
    onCancel: () => editor.events.selectSelectionTool.dispatch(),
  };

  editor.events.openTextEditor.dispatch(request);
}

export class TextTool implements Tool {
  constructor(private readonly editor: CoreEditor) {
    this.editor.renderersContainer.update(
      this.editor.drawingEntitiesManager.unselectAllDrawingEntities(),
    );
  }

  click(event: MouseEvent) {
    if (this.editor.isSequenceEditInRNABuilderMode) {
      return;
    }

    const renderer = (event.target as { __data__?: unknown } | null)?.__data__;

    if (renderer instanceof TextRenderer) {
      editTextInEditor(this.editor, renderer.text);
      return;
    }

    createTextInEditor(
      this.editor,
      Coordinates.canvasToModel(this.editor.lastCursorPositionOfCanvas),
    );
  }
}
