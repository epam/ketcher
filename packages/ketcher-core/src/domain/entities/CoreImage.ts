import type { BaseRenderer } from 'application/render';
import type { ImageRenderer } from 'application/render/renderers/ImageRenderer';
import { DrawingEntity } from 'domain/entities/DrawingEntity';
import { Vec2 } from 'domain/entities/vec2';
import type { initiallySelectedType } from 'domain/entities/BaseMicromoleculeEntity';
import {
  getBoxHandles,
  type ResizableEntity,
  type ResizeHandle,
} from 'domain/entities/ResizableEntity';
import {
  getResizedImageCorners,
  type ImageReferenceName,
} from 'domain/entities/image';

const IMAGE_REFERENCE_BY_HANDLE: Partial<
  Record<ResizeHandle, ImageReferenceName>
> = {
  topLeft: 'topLeftPosition',
  top: 'topMiddlePosition',
  topRight: 'topRightPosition',
  right: 'rightMiddlePosition',
  bottomRight: 'bottomRightPosition',
  bottom: 'bottomMiddlePosition',
  bottomLeft: 'bottomLeftPosition',
  left: 'leftMiddlePosition',
};

export class Image extends DrawingEntity implements ResizableEntity {
  public renderer?: ImageRenderer = undefined;

  constructor(
    public bitmap: string,
    public pos: [Vec2, Vec2],
    public initiallySelected?: initiallySelectedType,
  ) {
    super();
  }

  public get center(): Vec2 {
    return Vec2.centre(this.pos[0], this.pos[1]);
  }

  public get halfSize(): Vec2 {
    const size = Vec2.diff(this.pos[1], this.pos[0]).scaled(0.5);

    return new Vec2(Math.abs(size.x), Math.abs(size.y));
  }

  public get topLeft(): Vec2 {
    return this.center.sub(this.halfSize);
  }

  public override get position(): Vec2 {
    return this.center;
  }

  public setRenderer(renderer: ImageRenderer): void {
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
    return getBoxHandles(this.pos);
  }

  public getResizedPositions(handle: ResizeHandle, point: Vec2): [Vec2, Vec2] {
    const referenceName = IMAGE_REFERENCE_BY_HANDLE[handle];
    const referencePosition = this.handles[handle];

    if (!referenceName || !referencePosition) {
      return [new Vec2(this.pos[0]), new Vec2(this.pos[1])];
    }

    return getResizedImageCorners(
      this.topLeft,
      this.center.add(this.halfSize),
      referenceName,
      referencePosition,
      point,
    );
  }
}
