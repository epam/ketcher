import type { BaseRenderer } from 'application/render';
import type { TextRenderer } from 'application/render/renderers/TextRenderer';
import { DrawingEntity } from 'domain/entities/DrawingEntity';
import { Vec2 } from 'domain/entities/vec2';
import type { initiallySelectedType } from 'domain/entities/BaseMicromoleculeEntity';

export class Text extends DrawingEntity {
  public renderer?: TextRenderer = undefined;
  public pos: Vec2[] = [];

  constructor(
    public content: string,
    position: Vec2,
    public initiallySelected?: initiallySelectedType,
  ) {
    super(new Vec2(position));
  }

  public get center(): Vec2 {
    const [topLeft, , bottomRight] = this.pos;

    return topLeft && bottomRight
      ? Vec2.centre(topLeft, bottomRight)
      : this.position;
  }

  public setPos(pos: Vec2[]) {
    this.pos = pos;
  }

  public setRenderer(renderer: TextRenderer): void {
    super.setBaseRenderer(renderer as BaseRenderer);
    this.renderer = renderer;
  }

  public override moveRelative(delta: Vec2): void {
    super.moveRelative(delta);
    this.pos = this.pos.map((point) => point.add(delta));
  }

  public override moveAbsolute(position: Vec2) {
    this.moveRelative(Vec2.diff(position, this.position));
  }
}
