import { BaseMode } from 'application/editor/modes/BaseMode';
import type { LayoutMode } from 'application/editor/modes/types';
import ZoomTool from '../tools/Zoom';
import { Coordinates } from '../shared/coordinates';
import { provideEditorInstance } from '../editorSingleton';
import { Command } from 'domain/entities/Command';
import { ReinitializeModeOperation } from 'application/editor/operations/modes';
import { Vec2 } from 'domain/entities';
import type { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { registerMode } from './modesRegistry';
import { getRenderedStructuresBbox } from 'application/render/renderers/utils';

export class SnakeMode extends BaseMode {
  constructor(previousMode?: LayoutMode) {
    super('snake-layout-mode', previousMode);
  }

  public initialize(
    _shouldRemoveSelection: boolean,
    _isUndo = false,
    _shouldReArrangeChains = false,
    _shouldForceRecalculateAntisense = false,
    isHistoryReplay = false,
  ) {
    const command = super.initialize();
    const editor = provideEditorInstance();

    // The original command already contains the layout operations.
    const modelChanges =
      _isUndo || isHistoryReplay
        ? new Command()
        : editor.drawingEntitiesManager.applySnakeLayout(true);

    editor.drawingEntitiesManager.applyFlexLayoutMode();
    command.merge(modelChanges);
    editor.renderersContainer.update(modelChanges);
    command.setUndoOperationReverse();

    if (editor.drawingEntitiesManager.hasMonomers) {
      editor.zoomTool.rememberZoomTransform();
      if (!isHistoryReplay) {
        editor.scrollToTopLeftCorner();
      }
    }

    return command;
  }

  getNewNodePosition() {
    const editor = provideEditorInstance();

    return Coordinates.modelToCanvas(
      editor.drawingEntitiesManager.bottomRightMonomerPosition,
    );
  }

  protected override getNewStaticObjectsPosition() {
    return provideEditorInstance().drawingEntitiesManager
      .bottomRightMonomerPosition;
  }

  async scrollForView() {
    const editor = provideEditorInstance();

    if (editor.drawingEntitiesManager.monomers.size === 0) {
      return;
    }

    const zoom = ZoomTool.instance;
    const drawnEntitiesBoundingBox = getRenderedStructuresBbox();

    if (zoom.isFitToCanvasHeight(drawnEntitiesBoundingBox.height)) {
      zoom.scrollTo(
        new Vec2(drawnEntitiesBoundingBox.left, drawnEntitiesBoundingBox.top),
        false,
        2,
      );
    } else {
      zoom.scrollTo(
        new Vec2(
          drawnEntitiesBoundingBox.left,
          drawnEntitiesBoundingBox.bottom,
        ),
        true,
        2,
      );
    }
  }

  applyAdditionalPasteOperations(
    mergedDrawingEntities: DrawingEntitiesManager,
  ) {
    const command = new Command();
    const editor = provideEditorInstance();

    command.addOperation(new ReinitializeModeOperation());
    command.merge(
      editor.drawingEntitiesManager.selectDrawingEntities(
        mergedDrawingEntities.allEntitiesArray,
      ),
    );

    return command;
  }

  isPasteAllowedByMode(): boolean {
    return true;
  }

  isPasteAvailable(): boolean {
    return true;
  }
}

registerMode('snake-layout-mode', SnakeMode);
