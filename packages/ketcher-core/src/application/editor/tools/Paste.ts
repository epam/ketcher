import type { CoreEditor } from 'application/editor/Editor';
import { EditorHistory } from 'application/editor/EditorHistory';
import type { BaseTool } from 'application/editor/tools/Tool';
import { Coordinates } from 'application/editor/shared/coordinates';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { Vec2 } from 'domain/entities/vec2';

interface PasteToolOptions {
  drawingEntitiesManager: DrawingEntitiesManager;
}

export class PasteTool implements BaseTool {
  private preview?: DrawingEntitiesManager = new DrawingEntitiesManager();

  constructor(
    private readonly editor: CoreEditor,
    options: unknown,
  ) {
    const { drawingEntitiesManager } = options as PasteToolOptions;

    this.editor.renderersContainer.update(
      this.editor.drawingEntitiesManager.unselectAllDrawingEntities(),
    );

    const { command } = drawingEntitiesManager.mergeInto(
      this.preview as DrawingEntitiesManager,
    );

    this.editor.renderersContainer.update(command);
    this.movePreview(
      this.isCursorOverCanvas ? this.cursorPosition : this.canvasCenter,
    );
  }

  private get canvasCenter() {
    const { width, height } = this.editor.zoomTool.canvasWrapperSize;

    return Coordinates.viewToModel(new Vec2(width / 2, height / 2));
  }

  private get cursorPosition() {
    return Coordinates.viewToModel(this.editor.lastCursorPosition);
  }

  private get isCursorOverCanvas() {
    const { x, y } = this.editor.lastCursorPosition;
    const { width, height } = this.editor.zoomTool.canvasWrapperSize;

    return x > 0 && y > 0 && x < width && y < height;
  }

  private get previewEntities() {
    return this.preview?.allEntitiesArray ?? [];
  }

  private movePreview(position: Vec2) {
    const entities = this.previewEntities;

    if (entities.length === 0) {
      return;
    }

    const offset = Vec2.diff(position, new Vec2(entities[0].position));

    this.hidePreview();
    entities.forEach((entity) => {
      entity.moveRelative(offset);
      entity.baseRenderer?.show(this.editor.theme);
    });
  }

  private hidePreview() {
    this.previewEntities.forEach((entity) => entity.baseRenderer?.remove());
  }

  mousemove() {
    this.movePreview(this.cursorPosition);
  }

  mouseup() {
    const { preview } = this;

    if (!preview) {
      return;
    }

    this.movePreview(this.cursorPosition);
    this.destroy();
    this.editor.events.selectSelectionTool.dispatch();

    const { command, mergedDrawingEntities } = preview.mergeInto(
      this.editor.drawingEntitiesManager,
    );

    command.merge(
      this.editor.drawingEntitiesManager.selectDrawingEntities(
        mergedDrawingEntities.allEntitiesArray,
      ),
    );

    this.editor.renderersContainer.update(command);
    EditorHistory.getInstance(this.editor).update(command);
  }

  mouseLeaveClientArea() {
    this.hidePreview();
  }

  destroy() {
    this.hidePreview();
    this.preview = undefined;
  }
}
