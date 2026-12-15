import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import type { D3SvgElementSelection } from 'application/render/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { Text } from 'domain/entities/CoreText';
import { Vec2 } from 'domain/entities/vec2';
import {
  HOVER_STROKE,
  HOVER_STROKE_WIDTH,
  SELECTION_COLOR,
} from 'application/render/renderers/constants';
import {
  getTextContentRows,
  getTextNodeStyles,
  normalizeTextWhitespace,
} from 'application/render/textContent';

type GroupElement = D3SvgElementSelection<SVGGElement, void>;

const EMPTY_ROW_TEXT = '\u00a0';

export class TextRenderer extends BaseRenderer {
  private selectionElement?: GroupElement;
  private canvasBox = { x: 0, y: 0, width: 0, height: 0 };

  constructor(public text: Text) {
    super(text);
    this.text.setRenderer(this);
  }

  private get outlineOffset() {
    return this.editorSettings.macroModeScale / 8;
  }

  private get fontSize() {
    return Math.ceil(1.9 * (this.editorSettings.macroModeScale / 6));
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

  private appendTextPart(
    parent: GroupElement,
    position: Vec2,
    content: string,
    styles: Record<string, string | number | undefined> = {},
  ) {
    const element = parent
      .append('text')
      .attr('x', position.x)
      .attr('y', position.y)
      .attr('dominant-baseline', 'central')
      .attr('font-family', 'Arial')
      .attr('font-size', `${this.fontSize}px`)
      .attr('fill', '#000000')
      .attr('data-testid', 'text-label')
      .attr('data-text-id', this.text.id)
      .text(content);

    Object.entries(styles).forEach(([name, value]) => {
      if (value !== undefined) {
        element.attr(name, value);
      }
    });

    return element.node()?.getBBox() ?? { x: 0, y: 0, width: 0, height: 0 };
  }

  private drawContent(parent: GroupElement) {
    const rows = getTextContentRows(this.text.content) ?? [];
    const start = Coordinates.modelToCanvas(this.text.position);
    let shiftY = 0;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;

    rows.forEach((textNodes) => {
      let shiftX = 0;
      let rowTop = Infinity;
      let rowBottom = -Infinity;
      const parts = textNodes.length
        ? textNodes.map((textNode) => ({
            content: normalizeTextWhitespace(textNode.text) || EMPTY_ROW_TEXT,
            styles: getTextNodeStyles(textNode, this.fontSize, this.fontSize),
          }))
        : [{ content: EMPTY_ROW_TEXT, styles: {} }];

      parts.forEach(({ content, styles }) => {
        const { shiftY: partShiftY = 0, ...attributes } = styles;
        const box = this.appendTextPart(
          parent,
          new Vec2(start.x + shiftX, start.y + shiftY + partShiftY),
          content,
          attributes,
        );

        shiftX += box.width;
        left = Math.min(left, box.x);
        right = Math.max(right, box.x + box.width);
        rowTop = Math.min(rowTop, box.y);
        rowBottom = Math.max(rowBottom, box.y + box.height);
      });

      top = Math.min(top, rowTop);
      bottom = Math.max(bottom, rowBottom);
      shiftY += Math.max(rowBottom - rowTop, 0);
    });

    this.canvasBox =
      left === Infinity
        ? { x: start.x, y: start.y, width: 0, height: 0 }
        : { x: left, y: top, width: right - left, height: bottom - top };
  }

  private updateModelBox() {
    const size = Coordinates.canvasToModel(
      new Vec2(this.canvasBox.width, this.canvasBox.height),
    );
    const { x, y } = this.text.position;

    this.text.setPos([
      new Vec2(x, y),
      new Vec2(x, y + size.y),
      new Vec2(x + size.x, y + size.y),
      new Vec2(x + size.x, y),
    ]);
  }

  public show() {
    this.rootElement = this.canvas
      .insert('g', `.monomer`)
      .data([this])
      .attr('data-testid', 'text') as never as GroupElement;

    this.drawContent(this.rootElement);
    this.updateModelBox();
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

    if (this.text.selected) {
      this.appendSelection();
    }
  }

  private appendSelection() {
    const selectionGroup = this.canvas
      .insert('g', ':first-child')
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element') as never as GroupElement;

    this.appendRect(selectionGroup, this.outlineOffset / 2)
      .attr('fill', 'none')
      .attr('stroke', SELECTION_COLOR)
      .attr('stroke-width', this.outlineOffset);

    this.selectionElement = selectionGroup;
  }

  public removeSelection() {
    this.selectionElement?.remove();
    this.selectionElement = undefined;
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
