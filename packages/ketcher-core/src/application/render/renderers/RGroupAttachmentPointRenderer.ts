import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import type { D3SvgElementSelection } from 'application/render/types';
import {
  Scale,
  isRGroupAttachmentPointNumberingRequired,
} from 'domain/helpers';
import type { Vec2 } from 'domain/entities/vec2';
import type { RGroupAttachmentPointDrawingEntity } from 'domain/entities/RGroupAttachmentPointDrawingEntity';
import { editorEvents } from 'application/editor/editorEvents';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import {
  RGROUP_ATTACHMENT_POINT_STEM_LENGTH,
  calculateRGroupAttachmentPointDirection,
} from 'application/render/renderers/rgroupAttachmentPointGeometry';

const STEM_LENGTH = RGROUP_ATTACHMENT_POINT_STEM_LENGTH;
const STUB_RADIUS = 2.5;
const STROKE_COLOR = '#333333';
const FONT_FAMILY = 'Arial';
const FONT_SIZE = 10;
const LABEL_OFFSET = 10;
const HOVER_CIRCLE_RADIUS = 10;
const HOVER_STROKE = '#0097A8';
const HOVER_STROKE_WIDTH = 1.2;

/**
 * Renders an R-group attachment point (primary/secondary) on the
 * macromolecules canvas as a hover-only overlay, matching
 * `RGroupRenderer`'s overlay pattern: its position is recomputed from its
 * attached atom's current position and bond geometry every time it is
 * shown, rather than being an independently selectable/movable entity.
 */
export class RGroupAttachmentPointRenderer extends BaseRenderer {
  private labelElement?: D3SvgElementSelection<SVGElement, void>;
  private endPointCanvas?: Vec2;

  constructor(
    public rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity,
  ) {
    super(rgroupAttachmentPointDrawingEntity);
    this.rgroupAttachmentPointDrawingEntity.setRenderer(this);
  }

  private get atom() {
    return this.rgroupAttachmentPointDrawingEntity.atom;
  }

  private get type() {
    return this.rgroupAttachmentPointDrawingEntity.type;
  }

  /**
   * Points away from the atom's existing bonds, using the same
   * largest-open-sector calculation `AtomRenderer` already uses to place
   * charge/CIP/stereo labels - a generic, bond-angle-aware direction with no
   * bonds (direction (1, 0)) and exactly one bond (directly opposite it)
   * both falling out of the same formula.
   */
  private calculateDirectionVector(): Vec2 {
    return calculateRGroupAttachmentPointDirection(this.atom);
  }

  private isNumberingRequired(): boolean {
    return isRGroupAttachmentPointNumberingRequired(
      provideEditorInstance().drawingEntitiesManager.rgroupAttachmentPoints.values(),
      (rgroupAttachmentPointDrawingEntity) =>
        rgroupAttachmentPointDrawingEntity.type === 'secondary',
    );
  }

  public show(): void {
    const directionVector = this.calculateDirectionVector();
    const startPoint = Scale.modelToCanvas(
      this.atom.position,
      this.editorSettings,
    );
    const endPoint = Scale.modelToCanvas(
      this.atom.position.addScaled(directionVector, STEM_LENGTH),
      this.editorSettings,
    );

    this.endPointCanvas = endPoint;

    this.rootElement = this.canvas
      .insert('g', '.monomer')
      .data([this])
      .attr('data-testid', 'r-group-attachment-point')
      .attr(
        'data-primary-or-secondary',
        this.type,
      ) as never as D3SvgElementSelection<SVGGElement, void>;

    this.rootElement
      .append('line')
      .attr('x1', startPoint.x)
      .attr('y1', startPoint.y)
      .attr('x2', endPoint.x)
      .attr('y2', endPoint.y)
      .attr('stroke', STROKE_COLOR)
      .attr('stroke-width', 1);

    this.rootElement
      .append('circle')
      .attr('cx', endPoint.x)
      .attr('cy', endPoint.y)
      .attr('r', STUB_RADIUS)
      .attr('fill', STROKE_COLOR);

    if (this.isNumberingRequired()) {
      this.appendLabel(endPoint, directionVector);
    }

    this.appendHoverAreaElement();
  }

  private appendLabel(endPoint: Vec2, directionVector: Vec2): void {
    const labelPosition = endPoint.addScaled(directionVector, LABEL_OFFSET);

    this.labelElement = this.canvas
      .append('text')
      .attr('x', labelPosition.x)
      .attr('y', labelPosition.y)
      .attr('font-size', FONT_SIZE)
      .attr('font-family', FONT_FAMILY)
      .attr('text-anchor', 'middle')
      .attr('data-testid', 'r-group-attachment-point-label')
      .text(
        this.type === 'primary' ? '1' : '2',
      ) as never as D3SvgElementSelection<SVGElement, void>;
  }

  public remove(): void {
    super.remove();
    this.labelElement?.remove();
    this.labelElement = undefined;
  }

  public drawSelection(): void {
    // R-group attachment points are rendered as hover-only macro overlays -
    // the attached atom is what is actually selected and moved.
  }

  public moveSelection(): void {
    // R-group attachment points are rendered as hover-only macro overlays -
    // the attached atom is what is actually selected and moved.
  }

  protected appendHover(): D3SvgElementSelection<
    SVGCircleElement,
    void
  > | void {
    if (!this.rootElement || this.hoverElement || !this.endPointCanvas) {
      return;
    }

    const hoverCircle = this.rootElement
      .insert('circle', ':first-child')
      .attr('cx', this.endPointCanvas.x)
      .attr('cy', this.endPointCanvas.y)
      .attr('r', HOVER_CIRCLE_RADIUS)
      .attr('fill', 'none')
      .attr('stroke', HOVER_STROKE)
      .attr('stroke-width', HOVER_STROKE_WIDTH)
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element') as never as D3SvgElementSelection<
      SVGCircleElement,
      void
    >;

    this.hoverElement = hoverCircle;

    return hoverCircle;
  }

  protected removeHover(): void {
    this.hoverElement?.remove();
    this.hoverElement = undefined;
  }

  protected appendHoverAreaElement(): void {
    if (!this.rootElement || !this.endPointCanvas) {
      return;
    }

    const hoverCircleAreaElement = this.rootElement
      .insert('circle', ':first-child')
      .data([this])
      .attr('cx', this.endPointCanvas.x)
      .attr('cy', this.endPointCanvas.y)
      .attr('r', HOVER_CIRCLE_RADIUS)
      .attr('fill', 'none')
      .attr('stroke', 'none')
      .attr('pointer-events', 'all')
      .attr('class', 'dynamic-element') as never as D3SvgElementSelection<
      SVGCircleElement,
      void
    >;

    this.hoverCircleAreaElement = hoverCircleAreaElement;

    hoverCircleAreaElement
      .on('mouseover', (event) => {
        editorEvents.mouseOverDrawingEntity.dispatch(event);
        this.appendHover();
      })
      .on('mouseleave', (event) => {
        editorEvents.mouseLeaveDrawingEntity.dispatch(event);
        this.removeHover();
      });
  }
}
