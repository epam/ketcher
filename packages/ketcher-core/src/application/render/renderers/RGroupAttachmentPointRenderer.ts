import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import type { D3SvgElementSelection } from 'application/render/types';
import { Scale } from 'domain/helpers';
import type { Vec2 } from 'domain/entities/vec2';
import type { RGroupAttachmentPointDrawingEntity } from 'domain/entities/RGroupAttachmentPointDrawingEntity';
import { editorEvents } from 'application/editor/editorEvents';
import {
  RGROUP_ATTACHMENT_POINT_STEM_LENGTH,
  calculateRGroupAttachmentPointDirection,
} from 'application/render/renderers/rgroupAttachmentPointGeometry';
import { getSvgCurveShapeAttachmentPoint } from 'application/render/draw';
import {
  HOVER_STROKE,
  HOVER_STROKE_WIDTH,
} from 'application/render/renderers/constants';

const STEM_LENGTH = RGROUP_ATTACHMENT_POINT_STEM_LENGTH;
// Matches micro mode's `lineattr`/`bondThicknessInPx` (draw.ts/options.ts):
// black, the same stroke width as a bond.
const STROKE_COLOR = '#000';
const STROKE_WIDTH = 2;
const FONT_FAMILY = 'Arial';
// Matches micro mode's default `fontszInPx` (`1.9 * (microModeScale / 6)`,
// see options.ts), then `rgroupAttachmentPointLabel`'s `fontszInPx * 0.9`.
const LABEL_FONT_SIZE_BASE_RATIO = 1.9 / 6;
const LABEL_FONT_SIZE_RATIO = 0.9;
// Matches micro mode's `getLabelPositionForAttachmentPoint`: offset from the
// atom position along the direction vector and its perpendicular, both
// scaled by `microModeScale` (not the shorter stem length).
const LABEL_ALONG_RATIO = 0.7;
const LABEL_PERP_RATIO = 0.17;
const HOVER_CIRCLE_RADIUS = 10;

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
   * Points away from the atom's existing bonds. With no bonds, a fixed
   * direction (1, 0); with two or more, the bisector of the largest open
   * sector between neighbors (the same calculation `AtomRenderer` uses to
   * place charge/CIP/stereo labels). An atom with exactly one bond is a
   * special case - see `calculateRGroupAttachmentPointDirection` - that
   * offsets from the bond's angle instead of bisecting, since bisecting a
   * single bond's "largest open sector" (the full 2π) would always land
   * directly opposite it.
   */
  private calculateDirectionVector(): Vec2 {
    return calculateRGroupAttachmentPointDirection(this.atom);
  }

  /**
   * `isNumberingRequired` is a canvas-wide rule (whether any secondary
   * attachment point exists anywhere) - computed once by `RenderersManager`,
   * which already owns the full `rgroupAttachmentPoints` collection for its
   * rerender passes, rather than read here by reaching into the editor and
   * scanning every other attachment point from a single entity's renderer.
   */
  public show(isNumberingRequired: boolean): void {
    const directionVector = this.calculateDirectionVector();
    // `Scale.modelToCanvas` scales by `microModeScale` - use the same field
    // for the wave glyph's size so it stays proportional to the stem.
    const microModeScale = this.editorSettings.microModeScale;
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

    // Matches micro mode's `draw.rgroupAttachmentPoint`: a straight stem
    // plus a wavy curve glyph at the end, both in the same stroke style.
    this.rootElement
      .append('path')
      .attr('d', `M${startPoint.x},${startPoint.y}L${endPoint.x},${endPoint.y}`)
      .attr('fill', 'none')
      .attr('stroke', STROKE_COLOR)
      .attr('stroke-width', STROKE_WIDTH)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round');

    this.rootElement
      .append('path')
      .attr(
        'd',
        getSvgCurveShapeAttachmentPoint(
          endPoint,
          directionVector,
          microModeScale,
        ),
      )
      .attr('fill', 'none')
      .attr('stroke', STROKE_COLOR)
      .attr('stroke-width', STROKE_WIDTH)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round');

    if (isNumberingRequired) {
      this.appendLabel(startPoint, directionVector, microModeScale);
    }

    this.appendHoverAreaElement();
  }

  private appendLabel(
    atomPositionCanvas: Vec2,
    directionVector: Vec2,
    microModeScale: number,
  ): void {
    const normal = directionVector.rotateSC(1, 0);
    const labelPosition = atomPositionCanvas
      .addScaled(normal, LABEL_PERP_RATIO * microModeScale)
      .addScaled(directionVector, LABEL_ALONG_RATIO * microModeScale);
    const fontSize =
      microModeScale * LABEL_FONT_SIZE_BASE_RATIO * LABEL_FONT_SIZE_RATIO;

    this.labelElement = this.canvas
      .append('text')
      .attr('x', labelPosition.x)
      .attr('y', labelPosition.y)
      .attr('font-size', fontSize)
      .attr('font-family', FONT_FAMILY)
      .attr('fill', STROKE_COLOR)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'middle')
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
