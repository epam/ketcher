import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import type { Operation } from 'domain/entities/Operation';
import type { SimpleObject } from 'domain/entities/CoreSimpleObject';
import type { Vec2 } from 'domain/entities/vec2';

export class SimpleObjectAddOperation implements Operation {
  public simpleObject: SimpleObject;
  public priority = 2;

  constructor(
    public addSimpleObjectChangeModel: (
      simpleObject?: SimpleObject,
    ) => SimpleObject,
    public deleteSimpleObjectChangeModel: (simpleObject: SimpleObject) => void,
  ) {
    this.simpleObject = this.addSimpleObjectChangeModel();
  }

  public execute(renderersManager: RenderersManager) {
    this.simpleObject = this.addSimpleObjectChangeModel(this.simpleObject);
    renderersManager.addSimpleObject(this.simpleObject);
  }

  public invert(renderersManager: RenderersManager) {
    this.deleteSimpleObjectChangeModel(this.simpleObject);
    renderersManager.deleteSimpleObject(this.simpleObject);
  }
}

export class SimpleObjectDeleteOperation implements Operation {
  public priority = 2;

  constructor(
    public simpleObject: SimpleObject,
    public deleteSimpleObjectChangeModel: (simpleObject: SimpleObject) => void,
    public addSimpleObjectChangeModel: (
      simpleObject: SimpleObject,
    ) => SimpleObject,
  ) {}

  public execute(renderersManager: RenderersManager) {
    this.deleteSimpleObjectChangeModel(this.simpleObject);
    renderersManager.deleteSimpleObject(this.simpleObject);
  }

  public invert(renderersManager: RenderersManager) {
    this.addSimpleObjectChangeModel(this.simpleObject);
    renderersManager.addSimpleObject(this.simpleObject);
  }
}

export class SimpleObjectResizeOperation implements Operation {
  constructor(
    public simpleObject: SimpleObject,
    private readonly previousPosition: [Vec2, Vec2],
    private readonly nextPosition: [Vec2, Vec2],
    private readonly setPositionChangeModel: (
      simpleObject: SimpleObject,
      position: [Vec2, Vec2],
    ) => void,
  ) {}

  public execute(renderersManager: RenderersManager) {
    this.setPositionChangeModel(this.simpleObject, this.nextPosition);
    renderersManager.redrawDrawingEntity(this.simpleObject);
  }

  public invert(renderersManager: RenderersManager) {
    this.setPositionChangeModel(this.simpleObject, this.previousPosition);
    renderersManager.redrawDrawingEntity(this.simpleObject);
  }
}
