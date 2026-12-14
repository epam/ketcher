import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import type { D3SvgElementSelection } from 'application/render/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { Image } from 'domain/entities/CoreImage';
import {
  HOVER_STROKE,
  HOVER_STROKE_WIDTH,
  SELECTION_COLOR,
} from 'application/render/renderers/constants';
import { appendResizeHandles } from 'application/render/renderers/resizeHandles';

type GroupElement = D3SvgElementSelection<SVGGElement, void>;

export class ImageRenderer extends BaseRenderer {
  private selectionElement?: GroupElement;
  private handlesElement?: GroupElement;

  constructor(public image: Image) {
    super(image);
    this.image.setRenderer(this);
  }

  private get outlineOffset() {
    return this.editorSettings.macroModeScale / 8;
  }

  private get canvasBox() {
    const topLeft = Coordinates.modelToCanvas(this.image.topLeft);
    const size = Coordinates.modelToCanvas(this.image.halfSize.scaled(2));

    return { x: topLeft.x, y: topLeft.y, width: size.x, height: size.y };
  }

  private appendRect(parent: GroupElement, offset = 0) {
    const { x, y, width, height } = this.canvasBox;

    return parent
      .append('rect')
      .attr('x', x - offset)
      .attr('y', y - offset)
      .attr('width', Math.max(width + 2 * offset, 0))
      .attr('height', Math.max(height + 2 * offset, 0));
  }

  public show() {
    const { x, y, width, height } = this.canvasBox;

    this.rootElement = this.canvas
      .insert('g', `.monomer`)
      .data([this])
      .attr('data-testid', 'image') as never as GroupElement;

    this.rootElement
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

  protected appendHoverAreaElement(): void {
    if (!this.rootElement) {
      return;
    }

    this.hoverAreaElement = this.appendRect(this.rootElement)
      .attr('fill', 'transparent')
      .attr('class', 'dynamic-element') as never as GroupElement;

    this.hoverAreaElement
      .on('mouseover', () => {
        this.appendHover();
      })
      .on('mouseout', () => {
        this.removeHover();
      });
  }

  protected appendHover(): GroupElement | void {
    if (!this.rootElement || this.hoverElement) {
      return;
    }

    const hoverElement = this.rootElement
      .insert('g', ':first-child')
      .attr('fill', 'none')
      .attr('stroke', HOVER_STROKE)
      .attr('stroke-width', HOVER_STROKE_WIDTH)
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element') as never as GroupElement;

    this.appendRect(hoverElement, this.outlineOffset);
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

    if (this.image.selected) {
      this.appendSelection();
    }
  }

  private appendSelection() {
    if (!this.rootElement) {
      return;
    }

    const selectionGroup = this.canvas
      .insert('g', ':first-child')
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element') as never as GroupElement;

    this.appendRect(selectionGroup, this.outlineOffset / 2)
      .attr('fill', 'none')
      .attr('stroke', SELECTION_COLOR)
      .attr('stroke-width', this.outlineOffset);

    this.selectionElement = selectionGroup;
    this.handlesElement = appendResizeHandles(
      this.rootElement,
      this.image.handles,
      'image-handle',
    );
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
