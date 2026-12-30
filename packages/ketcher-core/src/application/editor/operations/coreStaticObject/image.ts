import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import type { Operation } from 'domain/entities/Operation';
import type { Image } from 'domain/entities/CoreImage';

export class ImageAddOperation implements Operation {
  public image: Image;
  public priority = 2;

  constructor(
    public addImageChangeModel: (image?: Image) => Image,
    public deleteImageChangeModel: (image: Image) => void,
  ) {
    this.image = this.addImageChangeModel();
  }

  public execute(renderersManager: RenderersManager) {
    this.image = this.addImageChangeModel(this.image);
    renderersManager.addImage(this.image);
  }

  public invert(renderersManager: RenderersManager) {
    this.deleteImageChangeModel(this.image);
    renderersManager.deleteImage(this.image);
  }
}

export class ImageDeleteOperation implements Operation {
  public priority = 2;

  constructor(
    public image: Image,
    public deleteImageChangeModel: (image: Image) => void,
    public addImageChangeModel: (image: Image) => Image,
  ) {}

  public execute(renderersManager: RenderersManager) {
    this.deleteImageChangeModel(this.image);
    renderersManager.deleteImage(this.image);
  }

  public invert(renderersManager: RenderersManager) {
    this.addImageChangeModel(this.image);
    renderersManager.addImage(this.image);
  }
}
