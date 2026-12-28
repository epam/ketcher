import type { CoreEditor } from 'application/editor/Editor';
import { EditorHistory } from 'application/editor/EditorHistory';
import type { BaseTool } from 'application/editor/tools/Tool';
import { Coordinates } from 'application/editor/shared/coordinates';
import { ImageRenderer } from 'application/render/renderers/ImageRenderer';
import { IMAGE_SUPPORTED_MIME_TYPES } from 'domain/constants';
import {
  getImageHalfSizeInPixels,
  isSupportedImageType,
} from 'domain/entities/image';
import type { Vec2 } from 'domain/entities/vec2';
import { KetcherLogger } from 'utilities';

const TAG = 'tools/Image.ts';
const INPUT_ID = 'image-upload';

export class ImageTool implements BaseTool {
  constructor(private readonly editor: CoreEditor) {
    this.editor.renderersContainer.update(
      this.editor.drawingEntitiesManager.unselectAllDrawingEntities(),
    );
  }

  private getElement(): HTMLInputElement {
    const element = document.getElementById(INPUT_ID);

    if (element instanceof HTMLInputElement) {
      return element;
    }

    element?.remove();

    const uploader = document.createElement('input');
    uploader.style.display = 'none';
    uploader.id = INPUT_ID;
    uploader.type = 'file';
    uploader.accept = IMAGE_SUPPORTED_MIME_TYPES.join(',');
    document.body.appendChild(uploader);

    return uploader;
  }

  click(event: MouseEvent) {
    if (
      this.editor.isSequenceEditInRNABuilderMode ||
      event.target?.__data__ instanceof ImageRenderer
    ) {
      return;
    }

    const position = Coordinates.canvasToModel(
      this.editor.lastCursorPositionOfCanvas,
    );
    const element = this.getElement();

    element.onchange = () => this.onFileUpload(element, position);
    element.click();
  }

  private reportError(message: string, error?: unknown) {
    KetcherLogger.error(TAG, message, error);
    this.editor.events.error.dispatch(message);
  }

  private onFileUpload(element: HTMLInputElement, position: Vec2) {
    element.onchange = null;

    const file = element.files?.[0];

    if (!file) {
      return;
    }

    if (!isSupportedImageType(file.type)) {
      element.value = '';
      this.reportError('Unsupported image type');
      return;
    }

    const image = new globalThis.Image();
    const reader = new FileReader();

    reader.addEventListener('load', () => {
      image.src = reader.result as string;
    });

    image.onload = () => {
      element.value = '';
      this.addImage(image, position);
    };

    image.onerror = (error) => {
      element.value = '';
      this.reportError('Cannot load image', error);
    };

    reader.readAsDataURL(file);
  }

  private addImage(image: HTMLImageElement, position: Vec2) {
    const halfSizeInPixels = getImageHalfSizeInPixels(
      image.width,
      image.height,
      image.src.length,
    );

    if (!halfSizeInPixels) {
      this.reportError('Image should be at least 16x16 pixels');
      return;
    }

    const halfSize = Coordinates.canvasToModel(halfSizeInPixels);
    const command = this.editor.drawingEntitiesManager.addImage(image.src, [
      position.sub(halfSize),
      position.add(halfSize),
    ]);

    this.editor.renderersContainer.update(command);
    EditorHistory.getInstance(this.editor).update(command);
    this.editor.events.selectSelectionTool.dispatch();
  }

  destroy() {
    const element = document.getElementById(INPUT_ID);

    if (element instanceof HTMLInputElement) {
      element.onchange = null;
    }
  }
}
