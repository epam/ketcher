import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import type { D3SvgElementSelection } from 'application/render/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { SimpleObject } from 'domain/entities/CoreSimpleObject';
import { SimpleObjectMode } from 'domain/entities/simpleObject';
import { Vec2 } from 'domain/entities/vec2';
import {
  HOVER_STROKE,
  HOVER_STROKE_WIDTH,
  SELECTION_COLOR,
} from 'application/render/renderers/constants';

const SIMPLE_OBJECT_STROKE_WIDTH = 2;
const HANDLE_RADIUS = 4;

type ShapeElement = D3SvgElementSelection<SVGElement, void>;

export class SimpleObjectRenderer extends BaseRenderer {
  private selectionElement?: ShapeElement;
  private handlesElement?: D3SvgElementSelection<SVGGElement, void>;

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

  private get outlineOffset() {
    return this.editorSettings.macroModeScale / 8;
  }

  private appendShape(
    parent: D3SvgElementSelection<SVGGElement, void>,
    offset = 0,
  ): ShapeElement {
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
    this.rootElement = this.canvas
      .insert('g', `.monomer`)
      .data([this])
      .attr('data-testid', 'simple-object')
      .attr(
        'data-mode',
        this.simpleObject.mode,
      ) as never as D3SvgElementSelection<SVGGElement, void>;

    this.appendShape(this.rootElement)
      .attr('fill', 'none')
      .attr('stroke', '#000')
      .attr('stroke-width', SIMPLE_OBJECT_STROKE_WIDTH)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round');

    this.appendHoverAreaElement();
    this.drawSelection();
  }

  protected appendHoverAreaElement(): void {
    if (!this.rootElement) {
      return;
    }

    this.hoverAreaElement = this.appendShape(this.rootElement)
      .attr('fill', 'none')
      .attr('stroke', 'transparent')
      .attr('stroke-width', 2 * this.outlineOffset)
      .attr('stroke-linecap', 'round')
      .attr('pointer-events', 'stroke')
      .attr('class', 'dynamic-element') as never as D3SvgElementSelection<
      SVGGElement,
      void
    >;

    this.hoverAreaElement
      .on('mouseover', () => {
        this.appendHover();
      })
      .on('mouseout', () => {
        this.removeHover();
      });
  }

  protected appendHover(): D3SvgElementSelection<SVGGElement, void> | void {
    if (!this.rootElement || this.hoverElement) {
      return;
    }

    const hoverElement = this.rootElement
      .insert('g', ':first-child')
      .attr('fill', 'none')
      .attr('stroke', HOVER_STROKE)
      .attr('stroke-width', HOVER_STROKE_WIDTH)
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element') as never as D3SvgElementSelection<
      SVGGElement,
      void
    >;

    if (this.simpleObject.mode === SimpleObjectMode.line) {
      hoverElement.append('path').attr('d', this.lineContourPath());
    } else {
      this.appendShape(hoverElement, this.outlineOffset);
      this.appendShape(hoverElement, -this.outlineOffset);
    }

    this.hoverElement = hoverElement;

    return hoverElement;
  }

  protected removeHover(): void {
    this.hoverElement?.remove();
    this.hoverElement = undefined;
  }

  public drawSelection() {
    if (!this.rootElement) {
      return;
    }

    this.removeSelection();

    if (this.simpleObject.selected) {
      this.appendSelection();
    }
  }

  private appendSelection() {
    const selectionGroup = this.canvas
      .insert('g', ':first-child')
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element') as never as D3SvgElementSelection<
      SVGGElement,
      void
    >;

    this.appendShape(selectionGroup)
      .attr('fill', 'none')
      .attr('stroke', SELECTION_COLOR)
      .attr('stroke-width', 2 * this.outlineOffset)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round');

    this.selectionElement = selectionGroup as never as ShapeElement;
    this.appendHandles();
  }

  private appendHandles() {
    if (!this.rootElement) {
      return;
    }

    const handlesElement = this.rootElement
      .append('g')
      .attr('class', 'dynamic-element') as never as D3SvgElementSelection<
      SVGGElement,
      void
    >;

    Object.entries(this.simpleObject.handles).forEach(([name, position]) => {
      const canvasPosition = Coordinates.modelToCanvas(position);

      handlesElement
        .append('circle')
        .attr('data-testid', 'simple-object-handle')
        .attr('data-handle', name)
        .attr('cx', canvasPosition.x)
        .attr('cy', canvasPosition.y)
        .attr('r', HANDLE_RADIUS)
        .attr('fill', '#000')
        .attr('pointer-events', 'all')
        .style('cursor', 'pointer');
    });

    this.handlesElement = handlesElement;
  }

  public removeSelection() {
    this.selectionElement?.remove();
    this.selectionElement = undefined;
    this.handlesElement?.remove();
    this.handlesElement = undefined;
  }

  public move() {
    if (!this.rootElement) {
      return;
    }

    this.remove();
    this.show();
  }

  public remove() {
    super.remove();
    this.removeHover();
    this.removeSelection();
  }

  public moveSelection(): void {
    this.move();
  }
}
