/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import { SELECTION_COLOR } from 'application/render/renderers/constants';
import type { D3SvgElementSelection } from 'application/render/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import { editorEvents } from 'application/editor/editorEvents';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { ketcherProvider } from 'application/ketcherProvider';
import type { CoreStereoFlag } from 'domain/entities/CoreStereoFlag';
import { StereoFlag as StereoFlagEnum } from 'domain/entities/fragment';
import { Vec2 } from 'domain/entities';

export class StereoFlagRenderer extends BaseRenderer {
  private selectionElement:
    | D3SvgElementSelection<SVGRectElement, void>
    | undefined;

  private textElement?: D3SvgElementSelection<SVGTextElement, void>;

  constructor(public stereoFlag: CoreStereoFlag) {
    super(stereoFlag);
    this.stereoFlag.setRenderer(this);
  }

  private get scaledPosition() {
    return Coordinates.modelToCanvas(this.stereoFlag.position);
  }

  /**
  Live settings read, same seam as `AtomRenderer`'s equivalent getter.
  Falls back to `undefined` when no ketcher instance/settings service is
  registered (e.g. in unit tests), so callers must supply their own defaults.
  */
  private get settings() {
    try {
      const editor = provideEditorInstance();
      return ketcherProvider
        .getKetcher(editor.ketcherId)
        .settingsService?.getSettings();
    } catch {
      return undefined;
    }
  }

  private get flagLabel(): string {
    const settings = this.settings;

    switch (this.stereoFlag.flagType) {
      case StereoFlagEnum.Abs: {
        return settings?.absFlagLabel ?? 'ABS';
      }
      case StereoFlagEnum.And: {
        return settings?.andFlagLabel ?? 'AND Enantiomer';
      }
      case StereoFlagEnum.Or: {
        return settings?.orFlagLabel ?? 'OR Enantiomer';
      }
      case StereoFlagEnum.Mixed: {
        return settings?.mixedFlagLabel ?? 'Mixed';
      }
      default: {
        return '';
      }
    }
  }

  private shouldDisplayStereoFlag(): boolean {
    const settings = this.settings;

    return (settings?.showStereoFlags ?? true) && !settings?.ignoreChiralFlag;
  }

  private getTextBBox() {
    const textNode = this.textElement?.node();
    if (!textNode) {
      const HOVER_PADDING = 4;
      return {
        x: -HOVER_PADDING,
        y: -10,
        width: 50,
        height: 16,
      };
    }
    return textNode.getBBox();
  }

  private setSelectionContourAttributes(
    selectionContourElement: D3SvgElementSelection<SVGRectElement, void>,
    position = new Vec2(0, 0),
  ) {
    const bbox = this.getTextBBox();
    const HOVER_PADDING = 4;

    return selectionContourElement
      .attr('x', position.x + bbox.x - HOVER_PADDING)
      .attr('y', position.y + bbox.y - HOVER_PADDING)
      .attr('width', bbox.width + HOVER_PADDING * 2)
      .attr('height', bbox.height + HOVER_PADDING * 2)
      .attr('rx', 4);
  }

  public show() {
    if (!this.shouldDisplayStereoFlag()) {
      return;
    }

    this.rootElement = this.canvas
      .insert('g', `.monomer`)
      .data([this])
      .attr('data-testid', 'stereo-flag')
      .attr('pointer-events', 'all')
      .attr(
        'transform',
        `translate(${this.scaledPosition.x}, ${this.scaledPosition.y})`,
      ) as never as D3SvgElementSelection<SVGGElement, void>;

    this.textElement = this.rootElement
      .append('text')
      .attr('font-family', 'Arial')
      .attr('font-size', '13px')
      .attr('fill', '#000')
      .attr('y', 4)
      .text(this.flagLabel);

    this.appendHoverAreaElement();
    this.drawSelection();
  }

  protected appendHover(): D3SvgElementSelection<SVGUseElement, void> | void {
    if (!this.rootElement) {
      return;
    }

    if (this.hoverElement) {
      return;
    }

    this.hoverElement = this.rootElement
      .insert('rect', ':first-child')
      .attr('fill', 'none')
      .attr('stroke', '#0097A8')
      .attr('stroke-width', 1.2)
      .attr('pointer-events', 'none')
      .attr('class', 'dynamic-element');

    this.setSelectionContourAttributes(this.hoverElement);
  }

  protected appendHoverAreaElement(): void {
    if (!this.rootElement) {
      return;
    }

    this.hoverAreaElement = this.rootElement
      .append('rect')
      .attr('fill', 'none')
      .attr('stroke', 'none')
      .attr('pointer-events', 'all')
      .attr('class', 'dynamic-element') as D3SvgElementSelection<
      SVGRectElement,
      void
    >;

    this.setSelectionContourAttributes(this.hoverAreaElement);

    type RendererDataNode = Omit<SVGRectElement, '__data__'> & {
      __data__?: unknown;
    };

    this.hoverAreaElement.each((_, index, nodes) => {
      // Make sure selection tools can access renderer through event.target.__data__
      const node = nodes[index] as RendererDataNode;
      node.__data__ = this;
    });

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

  public drawSelection() {
    if (!this.rootElement) {
      return;
    }
    if (this.stereoFlag.selected) {
      this.appendSelection();
    } else {
      this.removeSelection();
    }
  }

  public appendSelection(): void {
    if (!this.rootElement || this.selectionElement) {
      return;
    }

    this.selectionElement = this.canvas
      ?.insert('rect', ':first-child')
      .attr('fill', SELECTION_COLOR)
      .attr('stroke', SELECTION_COLOR)
      .attr('class', 'dynamic-element');

    this.setSelectionContourAttributes(
      this.selectionElement,
      this.scaledPosition,
    );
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

  protected removeHover(): void {
    this.hoverElement?.remove();
    this.hoverElement = undefined;
  }

  public remove() {
    super.remove();
    this.removeHover();
    this.removeSelection();
  }

  /**
  Movement selection handling is done through move() method for stereo flags.
  This empty implementation satisfies the base interface.
  */
  public moveSelection(): void {}
}
