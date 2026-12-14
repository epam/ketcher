import type { BaseRenderer } from 'application/render';
import { DrawingEntity } from 'domain/entities/DrawingEntity';
import { SimpleObjectMode } from 'domain/entities/simpleObject';
import { Vec2 } from 'domain/entities/vec2';
import type { SimpleObjectRenderer } from 'application/render/renderers/SimpleObjectRenderer';
import type { initiallySelectedType } from 'domain/entities/BaseMicromoleculeEntity';

export type SimpleObjectBoxHandle =
  | 'topLeft'
  | 'top'
  | 'topRight'
  | 'right'
  | 'bottomRight'
  | 'bottom'
  | 'bottomLeft'
  | 'left';

export type SimpleObjectLineHandle = 'start' | 'end';

export type SimpleObjectHandle = SimpleObjectBoxHandle | SimpleObjectLineHandle;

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

  private get box() {
    const [first, second] = this.pos;

    return {
      left: Math.min(first.x, second.x),
      top: Math.min(first.y, second.y),
      right: Math.max(first.x, second.x),
      bottom: Math.max(first.y, second.y),
    };
  }

  public get handles(): Partial<Record<SimpleObjectHandle, Vec2>> {
    if (this.mode === SimpleObjectMode.line) {
      return { start: this.pos[0], end: this.pos[1] };
    }

    const { left, top, right, bottom } = this.box;
    const middleX = (left + right) / 2;
    const middleY = (top + bottom) / 2;

    return {
      topLeft: new Vec2(left, top),
      top: new Vec2(middleX, top),
      topRight: new Vec2(right, top),
      right: new Vec2(right, middleY),
      bottomRight: new Vec2(right, bottom),
      bottom: new Vec2(middleX, bottom),
      bottomLeft: new Vec2(left, bottom),
      left: new Vec2(left, middleY),
    };
  }

  public getResizedPositions(
    handle: SimpleObjectHandle,
    point: Vec2,
  ): [Vec2, Vec2] {
    if (handle === 'start') {
      return [new Vec2(point), new Vec2(this.pos[1])];
    }

    if (handle === 'end') {
      return [new Vec2(this.pos[0]), new Vec2(point)];
    }

    let { left, top, right, bottom } = this.box;

    if (handle === 'topLeft' || handle === 'left' || handle === 'bottomLeft') {
      left = point.x;
    }
    if (
      handle === 'topRight' ||
      handle === 'right' ||
      handle === 'bottomRight'
    ) {
      right = point.x;
    }
    if (handle === 'topLeft' || handle === 'top' || handle === 'topRight') {
      top = point.y;
    }
    if (
      handle === 'bottomLeft' ||
      handle === 'bottom' ||
      handle === 'bottomRight'
    ) {
      bottom = point.y;
    }

    return [new Vec2(left, top), new Vec2(right, bottom)];
  }
}
