import type { D3SvgElementSelection } from 'application/render/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { SimpleObject } from 'domain/entities/CoreSimpleObject';
import { SimpleObjectMode } from 'domain/entities/simpleObject';
import { Vec2 } from 'domain/entities/vec2';
import { SELECTION_COLOR } from 'application/render/renderers/constants';
import {
  StaticObjectRenderer,
  type GroupElement,
} from 'application/render/renderers/StaticObjectRenderer';
import { appendResizeHandles } from 'application/render/renderers/resizeHandles';

const SIMPLE_OBJECT_STROKE_WIDTH = 2;

type ShapeElement = D3SvgElementSelection<SVGElement, void>;

export class SimpleObjectRenderer extends StaticObjectRenderer {
  constructor(public simpleObject: SimpleObject) {
    super(simpleObject);
    this.simpleObject.setRenderer(this);
  }

  private get canvasPositions(): [Vec2, Vec2] {
    return [
      Coordinates.modelToCanvas(this.simpleObject.pos[0]),
      Coordinates.modelToCanvas(this.simpleObject.pos[1]),
    ];
  }

  private appendShape(parent: GroupElement, offset = 0): ShapeElement {
    const [start, end] = this.canvasPositions;

    switch (this.simpleObject.mode) {
      case SimpleObjectMode.ellipse:
        return parent
          .append('ellipse')
          .attr('cx', (start.x + end.x) / 2)
          .attr('cy', (start.y + end.y) / 2)
          .attr('rx', Math.max(Math.abs(end.x - start.x) / 2 + offset, 0))
          .attr(
            'ry',
            Math.max(Math.abs(end.y - start.y) / 2 + offset, 0),
          ) as never as ShapeElement;
      case SimpleObjectMode.rectangle:
        return parent
          .append('rect')
          .attr('x', Math.min(start.x, end.x) - offset)
          .attr('y', Math.min(start.y, end.y) - offset)
          .attr('width', Math.max(Math.abs(end.x - start.x) + 2 * offset, 0))
          .attr(
            'height',
            Math.max(Math.abs(end.y - start.y) + 2 * offset, 0),
          ) as never as ShapeElement;
      default:
        return parent
          .append('line')
          .attr('x1', start.x)
          .attr('y1', start.y)
          .attr('x2', end.x)
          .attr('y2', end.y) as never as ShapeElement;
    }
  }

  private lineContourPath() {
    const [start, end] = this.canvasPositions;
    const offset = this.outlineOffset;
    const direction = Vec2.diff(end, start);
    const length = direction.length();
    const normal =
      length === 0
        ? new Vec2(0, offset)
        : new Vec2(-direction.y, direction.x).scaled(offset / length);
    const a1 = start.add(normal);
    const b1 = end.add(normal);
    const b2 = end.sub(normal);
    const a2 = start.sub(normal);

    return (
      `M${a1.x},${a1.y}L${b1.x},${b1.y}` +
      `A${offset},${offset} 0 0 1 ${b2.x},${b2.y}` +
      `L${a2.x},${a2.y}` +
      `A${offset},${offset} 0 0 1 ${a1.x},${a1.y}Z`
    );
  }

  public show() {
    const rootElement = this.appendRootElement('simple-object').attr(
      'data-mode',
      this.simpleObject.mode,
    );

    this.appendShape(rootElement)
      .attr('fill', 'none')
      .attr('stroke', '#000')
      .attr('stroke-width', SIMPLE_OBJECT_STROKE_WIDTH)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round');

    this.appendHoverAreaElement();
    this.drawSelection();
  }

  protected drawHoverArea(parent: GroupElement): GroupElement {
    return this.appendShape(parent)
      .attr('fill', 'none')
      .attr('stroke', 'transparent')
      .attr('stroke-width', 2 * this.outlineOffset)
      .attr('stroke-linecap', 'round')
      .attr('pointer-events', 'stroke')
      .attr('class', 'dynamic-element') as never as GroupElement;
  }

  protected drawHoverOutline(parent: GroupElement): void {
    if (this.simpleObject.mode === SimpleObjectMode.line) {
      parent.append('path').attr('d', this.lineContourPath());
    } else {
      this.appendShape(parent, this.outlineOffset);
      this.appendShape(parent, -this.outlineOffset);
    }
  }

  protected drawSelectionBand(parent: GroupElement): void {
    this.appendShape(parent)
      .attr('fill', 'none')
      .attr('stroke', SELECTION_COLOR)
      .attr('stroke-width', 2 * this.outlineOffset)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round');
  }

  protected override drawHandles(parent: GroupElement) {
    return appendResizeHandles(
      parent,
      this.simpleObject.handles,
      'simple-object-handle',
    );
  }
}
