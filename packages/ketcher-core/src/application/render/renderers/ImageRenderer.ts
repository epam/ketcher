import { Coordinates } from 'application/editor/shared/coordinates';
import type { Image } from 'domain/entities/CoreImage';
import { StaticBoxRenderer } from 'application/render/renderers/StaticBoxRenderer';
import type { GroupElement } from 'application/render/renderers/StaticObjectRenderer';
import { appendResizeHandles } from 'application/render/renderers/resizeHandles';

export class ImageRenderer extends StaticBoxRenderer {
  constructor(public image: Image) {
    super(image);
    this.image.setRenderer(this);
  }

  protected get canvasBox() {
    const topLeft = Coordinates.modelToCanvas(this.image.topLeft);
    const size = Coordinates.modelToCanvas(this.image.halfSize.scaled(2));

    return { x: topLeft.x, y: topLeft.y, width: size.x, height: size.y };
  }

  public show() {
    const { x, y, width, height } = this.canvasBox;

    this.appendRootElement('image')
      .append('image')
      .attr('href', this.image.bitmap)
      .attr('x', x)
      .attr('y', y)
      .attr('width', Math.max(width, 0))
      .attr('height', Math.max(height, 0))
      .attr('preserveAspectRatio', 'none');

    this.appendHoverAreaElement();
    this.drawSelection();
  }

  protected override drawHandles(parent: GroupElement) {
    return appendResizeHandles(parent, this.image.handles, 'image-handle');
  }
}
