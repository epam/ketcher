import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import type { D3SvgElementSelection } from 'application/render/types';
import { Scale, getRGroupLogicText } from 'domain/helpers';
import { Box2Abs } from 'domain/entities/box2Abs';
import { Vec2 } from 'domain/entities/vec2';
import type { Atom } from 'domain/entities/CoreAtom';
import type { RGroupDrawingEntity } from 'domain/entities/RGroupDrawingEntity';
import { editorEvents } from 'application/editor/editorEvents';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { calculateRGroupAttachmentPointEndpoint } from 'application/render/renderers/rgroupAttachmentPointGeometry';
import {
  HOVER_STROKE,
  HOVER_STROKE_WIDTH,
} from 'application/render/renderers/constants';

const BORDER_EXT = new Vec2(0.05 * 7, 0.05 * 3);
const PADDING_VECTOR = new Vec2(0.2, 0.4);
const BRACKET_STROKE = '#a9a9a9';
const FONT_SIZE_SCALE_MULTIPLIER = 1.9;
const FONT_SIZE_SCALE_BASE = 5;
const LOGIC_TEXT_FONT_SIZE_RATIO = 0.7 / 1.2;
const LABEL_LINE_HEIGHT = 12;
const LOGIC_LINE_HEIGHT =
  Math.ceil(LABEL_LINE_HEIGHT * LOGIC_TEXT_FONT_SIZE_RATIO) + 2;
const HOVER_RECT_PADDING = 4;
const HOVER_RECT_RADIUS = 4;
// Micro mode's `ReRGroup.draw` shifts the "Rn=" label left by 1 lineWidth
// but the occurrence/RestH/logic text by 6 lineWidths, giving the logic
// text a visibly larger horizontal gap from the bracket than the label -
// mirror that gap here (tuned to 3x at macro's label scale) rather than
// using the label's offset for both.
const LABEL_HORIZONTAL_OFFSET = -4;
const LOGIC_HORIZONTAL_OFFSET = 3 * LABEL_HORIZONTAL_OFFSET;

interface BracketParams {
  center: Vec2;
  direction: Vec2;
  angleDirection: Vec2;
  width: number;
  height: number;
}

/**
 * Renders an R-group definition (brackets, "Rn=" label, occurrence, RestH,
 * and logic condition) on the macromolecules canvas as a hover-only
 * overlay, matching the existing `SGroupRenderer` bracket-overlay pattern:
 * it is recomputed from its member atoms' current positions every time it
 * is shown, rather than being an independently selectable/movable entity.
 */
export class RGroupRenderer extends BaseRenderer {
  private bracketBox?: Box2Abs;

  constructor(public rgroupDrawingEntity: RGroupDrawingEntity) {
    super(rgroupDrawingEntity);
    this.rgroupDrawingEntity.setRenderer(this);
  }

  private get rgroup() {
    return this.rgroupDrawingEntity.rgroup;
  }

  private get rgroupNumber() {
    return this.rgroupDrawingEntity.rgroupNumber;
  }

  // Mirrors micro mode's `ReRGroup.calcBBox`, which unions the fragments'
  // bbox with `getRGroupAttachmentPointsVBoxByAtomIds` before padding - so
  // the brackets leave room for the attachment-point stub instead of
  // cutting through it.
  private getAttachmentPointEndpoints(atom: Atom): Vec2[] {
    return [
      ...provideEditorInstance().drawingEntitiesManager.rgroupAttachmentPoints.values(),
    ]
      .filter(
        (rgroupAttachmentPoint) => rgroupAttachmentPoint.atom.id === atom.id,
      )
      .map((rgroupAttachmentPoint) =>
        calculateRGroupAttachmentPointEndpoint(rgroupAttachmentPoint.atom),
      );
  }

  private getAtomBoundingBoxInModelCoords(atom: Atom): Box2Abs {
    const renderer = atom.renderer;
    if (!renderer) {
      return new Box2Abs(atom.position, atom.position).extend(
        BORDER_EXT,
        BORDER_EXT,
      );
    }

    const contour = renderer.getHoverContour();
    const scale = this.editorSettings.microModeScale;

    if (contour.type === 'circle') {
      const radiusModel = contour.radius / scale;
      const center = contour.center.scaled(1 / scale);
      return new Box2Abs(
        new Vec2(center.x - radiusModel, center.y - radiusModel),
        new Vec2(center.x + radiusModel, center.y + radiusModel),
      );
    }

    const p0 = new Vec2(contour.x, contour.y).scaled(1 / scale);
    const p1 = new Vec2(
      contour.x + contour.width,
      contour.y + contour.height,
    ).scaled(1 / scale);
    return new Box2Abs(p0, p1);
  }

  private calculateBracketBox(): Box2Abs | null {
    const { memberAtoms } = this.rgroupDrawingEntity;
    let box: Box2Abs | undefined;

    const includeBox = (atomBox: Box2Abs) => {
      box = box ? Box2Abs.union(box, atomBox) : atomBox;
    };

    const includePoint = (point: Vec2) => {
      const pointBox = new Box2Abs(point, point).extend(BORDER_EXT, BORDER_EXT);
      includeBox(pointBox);
    };

    memberAtoms.forEach((atom) => {
      includeBox(this.getAtomBoundingBoxInModelCoords(atom));
      this.getAttachmentPointEndpoints(atom).forEach(includePoint);
    });

    if (!box) {
      return null;
    }

    // Mirrors micro mode's two-stage extension: `ReRGroup.calcBBox` extends
    // the member/AP union by BORDER_EXT, then `ReRGroup.draw` extends that
    // result again by PADDING_VECTOR before drawing the brackets.
    return box
      .extend(BORDER_EXT, BORDER_EXT)
      .extend(PADDING_VECTOR, PADDING_VECTOR);
  }

  public show(): void {
    const bracketBox = this.calculateBracketBox();

    if (!bracketBox) {
      return;
    }

    this.bracketBox = bracketBox;

    this.rootElement = this.canvas
      .insert('g', '.monomer')
      .data([this])
      .attr('data-testid', 'r-group-definition')
      .attr(
        'data-rgroup-number',
        String(this.rgroupNumber),
      ) as never as D3SvgElementSelection<SVGGElement, void>;

    this.drawBrackets(bracketBox);
    this.appendLabels(bracketBox);
    this.appendHoverAreaElement();
  }

  private drawBrackets(bracketBox: Box2Abs): void {
    const brackets = this.getBracketParameters(bracketBox);
    brackets.forEach((bracket) => this.appendBracket(bracket));
  }

  private getBracketParameters(bracketBox: Box2Abs): BracketParams[] {
    const angleDirection = new Vec2(1, 0);
    const bracketDirection = angleDirection.rotateSC(1, 0);
    const bracketWidth = Math.min(0.25, bracketBox.sz().x * 0.3);
    const leftCenter = Vec2.lc2(
      angleDirection,
      bracketBox.p0.x,
      bracketDirection,
      0.5 * (bracketBox.p0.y + bracketBox.p1.y),
    );
    const rightCenter = Vec2.lc2(
      angleDirection,
      bracketBox.p1.x,
      bracketDirection,
      0.5 * (bracketBox.p0.y + bracketBox.p1.y),
    );
    const bracketHeight = bracketBox.sz().y;

    return [
      {
        center: leftCenter,
        direction: angleDirection.negated().rotateSC(1, 0),
        angleDirection: angleDirection.negated(),
        width: bracketWidth,
        height: bracketHeight,
      },
      {
        center: rightCenter,
        direction: bracketDirection,
        angleDirection,
        width: bracketWidth,
        height: bracketHeight,
      },
    ];
  }

  private appendBracket({
    center,
    direction,
    angleDirection,
    width,
    height,
  }: BracketParams): void {
    const scaledCenter = Scale.modelToCanvas(center, this.editorSettings);
    const scaledDirection = Scale.modelToCanvas(direction, this.editorSettings);
    const scaledAngleDirection = Scale.modelToCanvas(
      angleDirection,
      this.editorSettings,
    );
    const bracketPoint0 = scaledCenter.addScaled(
      scaledDirection,
      -0.5 * height,
    );
    const bracketPoint1 = scaledCenter.addScaled(scaledDirection, 0.5 * height);
    const bracketArc0 = bracketPoint0.addScaled(scaledAngleDirection, -width);
    const bracketArc1 = bracketPoint1.addScaled(scaledAngleDirection, -width);

    this.rootElement
      ?.append('path')
      .attr(
        'd',
        `M${bracketArc0.x},${bracketArc0.y}L${bracketPoint0.x},${bracketPoint0.y}L${bracketPoint1.x},${bracketPoint1.y}L${bracketArc1.x},${bracketArc1.y}`,
      )
      .attr('fill', 'none')
      .attr('stroke', BRACKET_STROKE)
      .attr('stroke-width', 1);
  }

  // Matches micro mode's `ReRGroup.draw`: the "Rn=" label sits dead center of
  // the bracket height (vertical offset 0), and each logic-text line stacks
  // below it, offset by half the label's height plus that line's own
  // position in the stack.
  private appendLabels(bracketBox: Box2Abs): void {
    const leftCenter = Scale.modelToCanvas(
      new Vec2(bracketBox.p0.x, 0.5 * (bracketBox.p0.y + bracketBox.p1.y)),
      this.editorSettings,
    );

    this.appendText(
      leftCenter.add(new Vec2(LABEL_HORIZONTAL_OFFSET, 0)),
      `R${this.rgroupNumber}=`,
      { 'text-anchor': 'end' },
    );

    const logicText = getRGroupLogicText(this.rgroupNumber, this.rgroup);
    const logicLines = logicText.split('\n');

    logicLines.forEach((line, index) => {
      const verticalOffset =
        LABEL_LINE_HEIGHT / 2 + LOGIC_LINE_HEIGHT * (index + 0.5);

      this.appendText(
        leftCenter.add(new Vec2(LOGIC_HORIZONTAL_OFFSET, verticalOffset)),
        line,
        { 'text-anchor': 'end' },
        LOGIC_TEXT_FONT_SIZE_RATIO,
      );
    });
  }

  private appendText(
    position: Vec2,
    text: string,
    attributes?: Record<string, string>,
    fontSizeRatio = 1,
  ): void {
    const textElement = this.rootElement
      ?.append('text')
      .attr('x', position.x)
      .attr('y', position.y)
      // `y` is the vertical center we computed above, not a baseline - this
      // keeps the glyph centered on it instead of sitting below it.
      .attr('dominant-baseline', 'middle')
      .attr(
        'font-size',
        Math.ceil(
          FONT_SIZE_SCALE_MULTIPLIER *
            (this.editorSettings.macroModeScale / FONT_SIZE_SCALE_BASE) *
            fontSizeRatio,
        ),
      )
      .attr('data-testid', 'r-group-definition-label')
      .attr('data-label-text', text)
      .text(text);

    if (attributes) {
      Object.entries(attributes).forEach(([attribute, value]) => {
        textElement?.attr(attribute, value);
      });
    }
  }

  public drawSelection(): void {
    // R-group definitions are rendered as hover-only macro overlays - the
    // member atoms are what is actually selected and moved.
  }

  public moveSelection(): void {
    // R-group definitions are rendered as hover-only macro overlays - the
    // member atoms are what is actually selected and moved.
  }

  private getScaledBracketBox(): Box2Abs | undefined {
    return this.bracketBox?.transform(Scale.modelToCanvas, this.editorSettings);
  }

  private setHoverRectAttributes(
    element: D3SvgElementSelection<SVGRectElement, void>,
  ): void {
    const scaledBracketBox = this.getScaledBracketBox();

    if (!scaledBracketBox) {
      return;
    }

    const size = scaledBracketBox.sz();

    element
      .attr('x', scaledBracketBox.p0.x - HOVER_RECT_PADDING)
      .attr('y', scaledBracketBox.p0.y - HOVER_RECT_PADDING)
      .attr('width', size.x + HOVER_RECT_PADDING * 2)
      .attr('height', size.y + HOVER_RECT_PADDING * 2)
      .attr('rx', HOVER_RECT_RADIUS)
      .attr('ry', HOVER_RECT_RADIUS);
  }

  protected appendHover(): D3SvgElementSelection<SVGGElement, void> | void {
    if (!this.rootElement || this.hoverElement || !this.bracketBox) {
      return;
    }

    const hoverGroup = this.rootElement
      .insert('g', ':first-child')
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element') as D3SvgElementSelection<
      SVGGElement,
      void
    >;

    const hoverRect = hoverGroup
      .append('rect')
      .attr('fill', 'none')
      .attr('stroke', HOVER_STROKE)
      .attr('stroke-width', HOVER_STROKE_WIDTH);

    this.setHoverRectAttributes(hoverRect);
    this.hoverElement = hoverGroup;

    return this.hoverElement;
  }

  protected removeHover(): void {
    this.hoverElement?.remove();
    this.hoverElement = undefined;
  }

  protected appendHoverAreaElement(): void {
    if (!this.rootElement || !this.bracketBox) {
      return;
    }

    this.hoverAreaElement = this.rootElement
      .insert('rect', ':first-child')
      .data([this])
      .attr('fill', 'none')
      .attr('stroke', 'none')
      .attr('pointer-events', 'all')
      .attr('class', 'dynamic-element') as never as D3SvgElementSelection<
      SVGRectElement,
      void
    >;

    this.setHoverRectAttributes(this.hoverAreaElement);

    this.hoverAreaElement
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
