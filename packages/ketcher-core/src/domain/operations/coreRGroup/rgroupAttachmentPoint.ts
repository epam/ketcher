import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import type { Operation } from 'domain/entities/Operation';
import type { RGroupAttachmentPointDrawingEntity } from 'domain/entities/RGroupAttachmentPointDrawingEntity';

export class RGroupAttachmentPointAddOperation implements Operation {
  public rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity;
  public priority = 2;

  constructor(
    public addRGroupAttachmentPointChangeModel: (
      rgroupAttachmentPointDrawingEntity?: RGroupAttachmentPointDrawingEntity,
    ) => RGroupAttachmentPointDrawingEntity,
    public deleteRGroupAttachmentPointChangeModel: (
      rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity,
    ) => void,
  ) {
    this.rgroupAttachmentPointDrawingEntity =
      this.addRGroupAttachmentPointChangeModel();
  }

  public execute(renderersManager: RenderersManager) {
    this.rgroupAttachmentPointDrawingEntity =
      this.addRGroupAttachmentPointChangeModel(
        this.rgroupAttachmentPointDrawingEntity,
      );
    renderersManager.addRGroupAttachmentPoint(
      this.rgroupAttachmentPointDrawingEntity,
    );
  }

  public invert(renderersManager: RenderersManager) {
    this.deleteRGroupAttachmentPointChangeModel(
      this.rgroupAttachmentPointDrawingEntity,
    );
    renderersManager.deleteRGroupAttachmentPoint(
      this.rgroupAttachmentPointDrawingEntity,
    );
  }
}

export class RGroupAttachmentPointDeleteOperation implements Operation {
  public priority = 2;

  constructor(
    public rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity,
    public deleteRGroupAttachmentPointChangeModel: (
      rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity,
    ) => void,
    public addRGroupAttachmentPointChangeModel: (
      rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity,
    ) => RGroupAttachmentPointDrawingEntity,
  ) {}

  public execute(renderersManager: RenderersManager) {
    this.deleteRGroupAttachmentPointChangeModel(
      this.rgroupAttachmentPointDrawingEntity,
    );
    renderersManager.deleteRGroupAttachmentPoint(
      this.rgroupAttachmentPointDrawingEntity,
    );
  }

  public invert(renderersManager: RenderersManager) {
    this.addRGroupAttachmentPointChangeModel(
      this.rgroupAttachmentPointDrawingEntity,
    );
    renderersManager.addRGroupAttachmentPoint(
      this.rgroupAttachmentPointDrawingEntity,
    );
  }
}
