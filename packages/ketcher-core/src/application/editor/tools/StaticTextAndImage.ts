import type { CoreEditor } from 'application/editor/Editor';
import { Coordinates } from 'application/editor/shared/coordinates';
import {
  getImageFileInput,
  readImageFile,
} from 'application/editor/shared/readImageFile';
import {
  commitStaticObjectCommand,
  editStaticText,
} from 'application/editor/shared/staticObjectEditing';
import type { BaseTool } from 'application/editor/tools/Tool';
import { StaticObjectRenderer } from 'application/render/renderers/StaticObjectRenderer';
import type { CoreStaticObject } from 'domain/entities/CoreStaticObject';
import type { Vec2 } from 'domain/entities/vec2';
import { IMAGE_VALIDATION_MESSAGES } from 'domain/staticObjects/image';
import { KetcherLogger } from 'utilities';

const IMAGE_INPUT_ID = 'macromolecules-image-upload';

function pointerInModel(editor: CoreEditor): Vec2 {
  return Coordinates.canvasToModel(editor.lastCursorPositionOfCanvas);
}

function getTextObjectFromEvent(event: MouseEvent): CoreStaticObject | null {
  const renderer = (event.target as { __data__?: unknown } | null)?.__data__;

  return renderer instanceof StaticObjectRenderer &&
    renderer.staticObject.content.type === 'text'
    ? renderer.staticObject
    : null;
}

export class StaticTextTool implements BaseTool {
  constructor(private readonly editor: CoreEditor) {}

  click(event: MouseEvent) {
    editStaticText(
      this.editor,
      getTextObjectFromEvent(event),
      pointerInModel(this.editor),
    );
  }

  destroy() {
    // intentional no-op: the text tool keeps no state between clicks
  }
}

export class StaticImageTool implements BaseTool {
  private readonly input = getImageFileInput(IMAGE_INPUT_ID);

  constructor(private readonly editor: CoreEditor) {}

  click() {
    const center = pointerInModel(this.editor);
    this.input.onchange = () => {
      void this.upload(center);
    };
    this.input.click();
  }

  private async upload(center: Vec2) {
    this.input.onchange = null;
    const file = this.input.files?.[0];
    if (!file) {
      return;
    }

    const result = await readImageFile(file);
    this.input.value = '';

    if ('error' in result) {
      const message = IMAGE_VALIDATION_MESSAGES[result.error];
      KetcherLogger.error('StaticImageTool::upload', message);
      this.editor.events.error.dispatch(message);
      return;
    }

    const halfSize = Coordinates.canvasToModel(result.halfSizePx);
    commitStaticObjectCommand(
      this.editor,
      this.editor.drawingEntitiesManager.addStaticObject({
        type: 'image',
        bitmap: result.dataUrl,
        box: { min: center.sub(halfSize), max: center.add(halfSize) },
      }),
    );
  }

  destroy() {
    this.input.onchange = null;
  }
}
