import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import type { Operation } from 'domain/entities/Operation';
import type { ResizableEntity } from 'domain/entities/ResizableEntity';
import type { Vec2 } from 'domain/entities/vec2';

export class ResizeOperation implements Operation {
  constructor(
    public entity: ResizableEntity,
    private readonly previousPosition: [Vec2, Vec2],
    private readonly nextPosition: [Vec2, Vec2],
    private readonly setPositionChangeModel: (
      entity: ResizableEntity,
      position: [Vec2, Vec2],
    ) => void,
  ) {}

  public execute(renderersManager: RenderersManager) {
    this.setPositionChangeModel(this.entity, this.nextPosition);
    renderersManager.redrawDrawingEntity(this.entity);
  }

  public invert(renderersManager: RenderersManager) {
    this.setPositionChangeModel(this.entity, this.previousPosition);
    renderersManager.redrawDrawingEntity(this.entity);
  }
}
