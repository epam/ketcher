import type { CoreEditor } from 'application/editor/Editor';
import { EditorHistory } from 'application/editor/EditorHistory';
import type { BaseTool } from 'application/editor/tools/Tool';
import { ToolName } from 'application/editor/tools/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import { makeCircleFromEllipse } from 'application/editor/operations/simpleObject';
import { SimpleObjectRenderer } from 'application/render/renderers/SimpleObjectRenderer';
import { SimpleObject } from 'domain/entities/CoreSimpleObject';
import { SimpleObjectMode } from 'domain/entities/simpleObject';
import type { Vec2 } from 'domain/entities/vec2';

const TOOL_NAME_TO_MODE: Partial<Record<string, SimpleObjectMode>> = {
  [ToolName.shapeEllipse]: SimpleObjectMode.ellipse,
  [ToolName.shapeRectangle]: SimpleObjectMode.rectangle,
  [ToolName.shapeLine]: SimpleObjectMode.line,
};

export class SimpleObjectTool implements BaseTool {
  private readonly mode: SimpleObjectMode;
  private startPosition?: Vec2;
  private preview?: SimpleObject;
  private previewRenderer?: SimpleObjectRenderer;

  constructor(
    private readonly editor: CoreEditor,
    options?: unknown,
  ) {
    const toolName = (options as { toolName?: string } | undefined)?.toolName;
    this.mode = TOOL_NAME_TO_MODE[toolName ?? ''] ?? SimpleObjectMode.rectangle;
    this.editor.renderersContainer.update(
      this.editor.drawingEntitiesManager.unselectAllDrawingEntities(),
    );
  }

  private get cursorPosition() {
    return Coordinates.canvasToModel(this.editor.lastCursorPositionOfCanvas);
  }

  private getEndPosition(startPosition: Vec2, isShiftPressed: boolean) {
    const endPosition = this.cursorPosition;

    return isShiftPressed && this.mode === SimpleObjectMode.ellipse
      ? makeCircleFromEllipse(startPosition, endPosition)
      : endPosition;
  }

  mousedown() {
    if (this.editor.isSequenceEditInRNABuilderMode) {
      return;
    }

    this.startPosition = this.cursorPosition;
  }

  mousemove(event: MouseEvent) {
    if (!this.startPosition) {
      return;
    }

    const position: [Vec2, Vec2] = [
      this.startPosition,
      this.getEndPosition(this.startPosition, event.shiftKey),
    ];

    if (!this.preview || !this.previewRenderer) {
      this.preview = new SimpleObject(this.mode, position);
      this.previewRenderer = new SimpleObjectRenderer(this.preview);
    } else {
      this.preview.pos = position;
      this.previewRenderer.remove();
    }

    this.previewRenderer.show();
  }

  mouseup(event: MouseEvent) {
    const startPosition = this.startPosition;
    const hasPreview = Boolean(this.preview);

    this.startPosition = undefined;
    this.removePreview();

    if (!startPosition || !hasPreview) {
      return;
    }

    const endPosition = this.getEndPosition(startPosition, event.shiftKey);

    if (endPosition.equals(startPosition)) {
      return;
    }

    const command = this.editor.drawingEntitiesManager.addSimpleObject(
      this.mode,
      [startPosition, endPosition],
    );

    this.editor.renderersContainer.update(command);
    EditorHistory.getInstance(this.editor).update(command);
    this.editor.events.selectSelectionTool.dispatch();
  }

  private removePreview() {
    this.previewRenderer?.remove();
    this.previewRenderer = undefined;
    this.preview = undefined;
  }

  destroy() {
    this.removePreview();
  }
}
