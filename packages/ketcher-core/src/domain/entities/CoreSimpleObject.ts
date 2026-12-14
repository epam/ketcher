import type { BaseRenderer } from 'application/render';
import { DrawingEntity } from 'domain/entities/DrawingEntity';
import type { SimpleObjectMode } from 'domain/entities/simpleObject';
import { Vec2 } from 'domain/entities/vec2';
import type { SimpleObjectRenderer } from 'application/render/renderers/SimpleObjectRenderer';
import type { initiallySelectedType } from 'domain/entities/BaseMicromoleculeEntity';

export class SimpleObject extends DrawingEntity {
  public renderer?: SimpleObjectRenderer = undefined;

  constructor(
    public mode: SimpleObjectMode,
    public pos: [Vec2, Vec2],
    public initiallySelected?: initiallySelectedType,
  ) {
    super();
  }

  public get center(): Vec2 {
    return Vec2.centre(this.pos[0], this.pos[1]);
  }

  public override get position(): Vec2 {
    return this.center;
  }

  public setRenderer(renderer: SimpleObjectRenderer): void {
    super.setBaseRenderer(renderer as BaseRenderer);
    this.renderer = renderer;
  }

  public override moveRelative(delta: Vec2): void {
    this.pos = [this.pos[0].add(delta), this.pos[1].add(delta)];
  }

  public override moveAbsolute(position: Vec2) {
    this.moveRelative(Vec2.diff(position, this.center));
  }
}
