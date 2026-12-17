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

import type { Box2Abs } from 'domain/entities/box2Abs';
import type ReStruct from './restruct';
import type { Render } from '../raphaelRender';
import type { RenderOptions } from '../render.types';
import type { Element, RaphaelPaper, RaphaelSet } from 'raphael';
import { Scale } from 'domain/helpers';
import Visel from './visel';
import { IMAGE_KEY } from 'domain/constants';

class ReObject {
  public visel: Visel;
  public hover = false;
  public hovering: RaphaelSet | Element | null = null;
  public selected = false;
  public selectionPlate: RaphaelSet | Element | null = null;
  public selectionOutline: RaphaelSet | Element | null = null;

  constructor(viselType: string) {
    this.visel = new Visel(viselType);
  }

  changeSelectionStyle(options: RenderOptions, shouldDrawOutline = true) {
    const { hoverStyle } = options;
    if (['simpleObject', IMAGE_KEY].includes(this.visel.type)) {
      this.hovering?.attr({
        'fill-opacity': this.selected ? 1 : 0,
      });
    } else {
      this.hovering?.attr({
        fill: hoverStyle.fill,
        'fill-opacity': this.selected ? 1 : 0,
        stroke: shouldDrawOutline ? hoverStyle.stroke : 'none',
      });
    }
  }

  getVBoxObj(render: Render): Box2Abs | null {
    let vbox = this.visel.boundingBox;
    if (vbox === null) return null;
    if (render.options.offset) {
      vbox = vbox.translate(render.options.offset.negated());
    }
    return vbox.transform(Scale.canvasToModel, render.options);
  }

  setHover(isHovered: boolean, render: Render, shouldDrawOutline = true): void {
    // TODO render should be field
    const { options } = render;
    if (isHovered) {
      let canReuseHover = 'hovering' in this && this.hovering !== null;
      if (canReuseHover) {
        if (this.hovering.type === 'set') {
          if (!this.hovering[0]) return;
          canReuseHover = !this.hovering[0].removed;
        } else {
          canReuseHover = !this.hovering.removed;
        }
      }
      if (canReuseHover) {
        this.changeSelectionStyle(options, shouldDrawOutline);
        this.hovering.show();
      } else {
        render.paper.setStart();
        this.drawHover(render, shouldDrawOutline);
        this.hovering = render.paper.setFinish();
      }
    } else if (this.hovering) {
      this.changeSelectionStyle(options, shouldDrawOutline);
      this.hovering.hide();
    }

    this.hover = isHovered;
  }

  drawHover(
    _render: Render,
    _shouldDrawOutline?: boolean,
  ): RaphaelSet | Element | void {
    throw new Error('ReObject.drawHover is not overridden.');
  }

  makeSelectionPlate(
    _restruct: ReStruct,
    _paper: RaphaelPaper,
    _styles: RenderOptions,
  ): RaphaelSet | Element | null {
    throw new Error('ReObject.makeSelectionPlate is not overridden');
  }

  makeSelectionOutline(
    _restruct: ReStruct,
    _paper: RaphaelPaper,
    _styles: RenderOptions,
  ): RaphaelSet | Element | null {
    return null;
  }
}

export default ReObject;
