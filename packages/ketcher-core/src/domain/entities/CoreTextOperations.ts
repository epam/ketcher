import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import type { Operation } from 'domain/entities/Operation';
import type { Text } from 'domain/entities/CoreText';

export class TextAddOperation implements Operation {
  public text: Text;
  public priority = 2;

  constructor(
    public addTextChangeModel: (text?: Text) => Text,
    public deleteTextChangeModel: (text: Text) => void,
  ) {
    this.text = this.addTextChangeModel();
  }

  public execute(renderersManager: RenderersManager) {
    this.text = this.addTextChangeModel(this.text);
    renderersManager.addText(this.text);
  }

  public invert(renderersManager: RenderersManager) {
    this.deleteTextChangeModel(this.text);
    renderersManager.deleteText(this.text);
  }
}

export class TextDeleteOperation implements Operation {
  public priority = 2;

  constructor(
    public text: Text,
    public deleteTextChangeModel: (text: Text) => void,
    public addTextChangeModel: (text: Text) => Text,
  ) {}

  public execute(renderersManager: RenderersManager) {
    this.deleteTextChangeModel(this.text);
    renderersManager.deleteText(this.text);
  }

  public invert(renderersManager: RenderersManager) {
    this.addTextChangeModel(this.text);
    renderersManager.addText(this.text);
  }
}

export class TextUpdateOperation implements Operation {
  constructor(
    public text: Text,
    private readonly previousContent: string,
    private readonly nextContent: string,
  ) {}

  public execute(renderersManager: RenderersManager) {
    this.text.content = this.nextContent;
    renderersManager.redrawDrawingEntity(this.text);
  }

  public invert(renderersManager: RenderersManager) {
    this.text.content = this.previousContent;
    renderersManager.redrawDrawingEntity(this.text);
  }
}
