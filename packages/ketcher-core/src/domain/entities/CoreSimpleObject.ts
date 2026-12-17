import type { BaseRenderer } from 'application/render';
import { DrawingEntity } from 'domain/entities/DrawingEntity';
import {
  SimpleObjectMode,
  resizeSimpleObjectByAnchor,
} from 'domain/entities/simpleObject';
import { Vec2 } from 'domain/entities/vec2';
import type { SimpleObjectRenderer } from 'application/render/renderers/SimpleObjectRenderer';
import type { initiallySelectedType } from 'domain/entities/BaseMicromoleculeEntity';
import {
  getBoxHandles,
  type ResizableEntity,
  type ResizeHandle,
} from 'domain/entities/ResizableEntity';

export class SimpleObject extends DrawingEntity implements ResizableEntity {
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

  public get handles(): Partial<Record<ResizeHandle, Vec2>> {
    if (this.mode === SimpleObjectMode.line) {
      return { start: this.pos[0], end: this.pos[1] };
    }

    return getBoxHandles(this.pos);
  }

  public getResizedPositions(handle: ResizeHandle, point: Vec2): [Vec2, Vec2] {
    const pos: [Vec2, Vec2] = [new Vec2(this.pos[0]), new Vec2(this.pos[1])];
    const anchor = this.handles[handle];

    if (anchor) {
      resizeSimpleObjectByAnchor(
        this.mode,
        pos,
        new Vec2(anchor),
        new Vec2(point),
      );
    }

    return pos;
  }
}
