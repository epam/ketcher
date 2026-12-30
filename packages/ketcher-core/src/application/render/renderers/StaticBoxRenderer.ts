import {
  StaticObjectRenderer,
  type GroupElement,
  type ShapeElement,
} from 'application/render/renderers/StaticObjectRenderer';
import { SELECTION_COLOR } from 'application/render/renderers/constants';

export interface CanvasBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export abstract class StaticBoxRenderer extends StaticObjectRenderer {
  protected abstract canvasBox: CanvasBox;

  private appendRect(parent: GroupElement, offset = 0): ShapeElement {
    const { x, y, width, height } = this.canvasBox;

    return parent
      .append<SVGElement>('rect')
      .attr('x', x - offset)
      .attr('y', y - offset)
      .attr('width', Math.max(width + 2 * offset, 0))
      .attr('height', Math.max(height + 2 * offset, 0));
  }

  protected drawHoverArea(parent: GroupElement): ShapeElement {
    return this.appendRect(parent)
      .attr('fill', 'transparent')
      .attr('class', 'dynamic-element');
  }

  protected drawHoverOutline(parent: GroupElement): void {
    this.appendRect(parent, this.outlineOffset);
  }

  protected drawSelectionBand(parent: GroupElement): void {
    this.appendRect(parent, this.outlineOffset / 2)
      .attr('fill', 'none')
      .attr('stroke', SELECTION_COLOR)
      .attr('stroke-width', this.outlineOffset);
  }
}
