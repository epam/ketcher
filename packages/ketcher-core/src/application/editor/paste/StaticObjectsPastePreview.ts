import type { CoreEditor } from 'application/editor/Editor';
import { EditorHistory } from 'application/editor/EditorHistory';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { ToolEventHandlerName } from 'application/editor/tools/Tool';
import type { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { Vec2 } from 'domain/entities/vec2';

export class StaticObjectsPastePreview {
  private drawingEntitiesManager?: DrawingEntitiesManager;

  constructor(private readonly editor: CoreEditor) {}

  public get isActive() {
    return Boolean(this.drawingEntitiesManager);
  }

  public start(drawingEntitiesManager: DrawingEntitiesManager) {
    this.editor.exitSequenceEditMode();
    drawingEntitiesManager.unselectAllDrawingEntities();
    this.drawingEntitiesManager = drawingEntitiesManager;
    this.editor.renderersContainer.update(
      this.editor.drawingEntitiesManager.unselectAllDrawingEntities(),
    );
    const position = this.isCursorInCanvas
      ? this.cursorPosition
      : this.canvasCenter;

    this.measureEntities(position);
    this.show(position);
  }

  public handleEvent(eventName: ToolEventHandlerName, event: Event) {
    const isOverCanvas =
      event.target instanceof Node && this.editor.canvas.contains(event.target);

    if (eventName === 'mousemove' && isOverCanvas) {
      this.show(this.cursorPosition);
    } else if (eventName === 'mouseLeaveClientArea') {
      this.hide();
    } else if (
      eventName === 'mouseup' &&
      isOverCanvas &&
      (event as MouseEvent).button === 0
    ) {
      this.place();
    }
  }

  public cancel() {
    if (!this.drawingEntitiesManager) {
      return;
    }

    this.drawingEntitiesManager = undefined;
    this.hide();
  }

  private get isCursorInCanvas() {
    const { width, height } = this.editor.zoomTool.canvasWrapperSize;
    const { x, y } = this.editor.lastCursorPosition;

    return x > 0 && x < width && y > 0 && y < height;
  }

  private get canvasCenter() {
    const { width, height } = this.editor.zoomTool.canvasWrapperSize;

    return Coordinates.viewToModel(new Vec2(width / 2, height / 2));
  }

  private get cursorPosition() {
    return Coordinates.viewToModel(this.editor.lastCursorPosition);
  }

  private measureEntities(position: Vec2) {
    this.show(position);
  }

  private moveTo(position: Vec2) {
    const entities = this.drawingEntitiesManager?.allEntitiesArray ?? [];

    if (entities.length === 0) {
      return;
    }

    const offset = Vec2.diff(position, entities[0].center);

    entities.forEach((entity) => entity.moveRelative(offset));
  }

  private show(position: Vec2) {
    if (!this.drawingEntitiesManager) {
      return;
    }

    this.moveTo(position);
    this.editor.transientDrawingView.showPastePreview({
      entities: this.drawingEntitiesManager.allEntitiesArray,
      theme: this.editor.theme,
    });
    this.editor.transientDrawingView.update();
  }

  private hide() {
    this.editor.transientDrawingView.hidePastePreview();
    this.editor.transientDrawingView.update();
  }

  private place() {
    const { drawingEntitiesManager } = this;

    if (!drawingEntitiesManager) {
      return;
    }

    this.moveTo(this.cursorPosition);
    this.cancel();
    this.editor.events.selectSelectionTool.dispatch();

    const { command, mergedDrawingEntities } = drawingEntitiesManager.mergeInto(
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
}
