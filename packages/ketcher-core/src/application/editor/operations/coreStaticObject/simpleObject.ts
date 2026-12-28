import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import type { Operation } from 'domain/entities/Operation';
import type { SimpleObject } from 'domain/entities/CoreSimpleObject';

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
