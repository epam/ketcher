import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import type { D3SvgElementSelection } from 'application/render/types';
import {
  HOVER_STROKE,
  HOVER_STROKE_WIDTH,
} from 'application/render/renderers/constants';

export type GroupElement = D3SvgElementSelection<SVGGElement, void>;

export abstract class StaticObjectRenderer extends BaseRenderer {
  private selectionElement?: GroupElement;
  private handlesElement?: GroupElement;

  protected abstract drawHoverArea(parent: GroupElement): GroupElement;
  protected abstract drawHoverOutline(parent: GroupElement): void;
  protected abstract drawSelectionBand(parent: GroupElement): void;

  protected drawHandles?(parent: GroupElement): GroupElement;

  protected get outlineOffset() {
    return this.editorSettings.macroModeScale / 8;
  }

  protected appendRootElement(testId: string): GroupElement {
    const rootElement = this.canvas
      .insert('g', `.monomer`)
      .data([this])
      .attr('data-testid', testId) as never as GroupElement;

    this.rootElement = rootElement;

    return rootElement;
  }

  protected appendHoverAreaElement(): void {
    if (!this.rootElement) {
      return;
    }

    this.hoverAreaElement = this.drawHoverArea(this.rootElement);
    this.hoverAreaElement
      .on('mouseover', () => {
        this.appendHover();
      })
      .on('mouseout', () => {
        this.removeHover();
      });
  }

  protected appendHover(): GroupElement | undefined {
    if (!this.rootElement || this.hoverElement) {
      return undefined;
    }

    const hoverElement = this.rootElement
      .insert('g', ':first-child')
      .attr('fill', 'none')
      .attr('stroke', HOVER_STROKE)
      .attr('stroke-width', HOVER_STROKE_WIDTH)
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element');

    this.drawHoverOutline(hoverElement);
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

    if (this.drawingEntity.selected) {
      this.appendSelection(this.rootElement);
    }
  }

  private appendSelection(rootElement: GroupElement) {
    const selectionElement = this.canvas
      .insert('g', ':first-child')
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element');

    this.drawSelectionBand(selectionElement);
    this.selectionElement = selectionElement;
    this.handlesElement = this.drawHandles?.(rootElement);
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

  public abstract show(): void;
}
