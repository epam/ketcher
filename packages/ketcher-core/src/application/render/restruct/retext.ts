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

import { Box2Abs } from 'domain/entities/box2Abs';
import type { Text } from 'domain/entities/text';
import { Vec2 } from 'domain/entities/vec2';
import { flatten } from 'lodash/fp';

import { LayerMap } from './generalEnumTypes';
import ReObject from './reobject';
import type ReStruct from './restruct';
import { removeFirstLineVerticalShift } from './retext.utils';
import {
  getTextContentRows,
  getTextNodeStyles,
  normalizeTextWhitespace,
} from '../textContent';
import { Scale } from 'domain/helpers';
import type { Element, RaphaelBaseElement, RaphaelPaper } from 'raphael';
import type { Render } from '../raphaelRender';
import type { RenderOptions } from '../render.types';

export type {
  SerializedTextNode,
  SerializedParagraphNode,
  SerializedRootNode,
  SerializedEditorState,
} from '../textContent';

const SCALE = 40; // from ketcher-core

class ReText extends ReObject {
  static isSelectable() {
    return true;
  }

  private readonly item: Text;
  paths: Array<Array<RaphaelBaseElement>> = [];

  constructor(text: Text) {
    super('text');
    this.item = text;
  }

  getReferencePoints(): Array<Vec2> {
    if (this.paths.length === 0) return [];

    const { p0, p1 } = this.getRelBox(this.paths);

    const p = this.item.position;
    const width = Math.abs(Vec2.diff(p0, p1).x) / SCALE;
    const height = Math.abs(Vec2.diff(p0, p1).y) / SCALE;

    const refPoints: Array<Vec2> = [];

    refPoints.push(
      this.item.position,
      new Vec2(p.x, p.y + height),
      new Vec2(p.x + width, p.y + height),
      new Vec2(p.x + width, p.y),
    );

    return refPoints;
  }

  getVBoxObj(): Box2Abs {
    const [leftTopPoint, _, rightBottomPoint] = this.getReferencePoints();
    return new Box2Abs(leftTopPoint, rightBottomPoint);
  }

  hoverPath(render: Render): Element {
    const { p0, p1 } = this.getRelBox(this.paths);
    const topLeft = p0.sub(render.options.offset);
    const { x: width, y: height } = p1.sub(p0);

    return render.paper.rect(topLeft.x, topLeft.y, width, height, 5);
  }

  getRelBox(paths: Array<Array<RaphaelBaseElement>>): { p0: Vec2; p1: Vec2 } {
    const firstElementOfFirstRow: RaphaelBaseElement = paths[0][0];
    const leftEdge = firstElementOfFirstRow.getBBox().x;

    const firstRow: Array<RaphaelBaseElement> = paths[0];
    const topEdge: number = Math.min(
      ...firstRow.map((path) => path.getBBox().y),
    );

    const widestRow: Array<RaphaelBaseElement> = paths.reduce(
      (widestRow, nextRow) =>
        this.getRowWidth(nextRow) > this.getRowWidth(widestRow)
          ? nextRow
          : widestRow,
      paths[0],
    );
    const lastElementOfWidestRow = widestRow.at(-1);
    const lastRow = paths.at(-1);

    if (!lastElementOfWidestRow || !lastRow) {
      throw new Error('Cannot get the bounds of empty selection paths');
    }

    const rightEdge: number =
      lastElementOfWidestRow.getBBox().x +
      lastElementOfWidestRow.getBBox().width;

    const bottomEdge: number = Math.max(
      ...lastRow.map((path) => path.getBBox().y + path.getBBox().height),
    );

    return {
      p0: new Vec2(leftEdge, topEdge),
      p1: new Vec2(rightEdge, bottomEdge),
    };
  }

  getRowWidth(row: Array<RaphaelBaseElement>): number {
    return row.reduce((rowWidth, nextRow) => {
      rowWidth += nextRow.getBBox().width;
      return rowWidth;
    }, 0);
  }

  drawHover(render: Render): Element | null {
    if (this.paths.length === 0) return null;
    const returnValue = this.hoverPath(render).attr(render.options.hoverStyle);
    render.ctab.addReObjectPath(LayerMap.hovering, this.visel, returnValue);
    return returnValue;
  }

  makeSelectionPlate(
    restruct: ReStruct,
    paper: RaphaelPaper,
    options: RenderOptions,
  ): Element | null {
    return this.paths.length === 0 || !paper
      ? null
      : this.hoverPath(restruct.render).attr(options.selectionStyle);
  }

  show(restruct: ReStruct, _id: number, options: RenderOptions): void {
    const render = restruct.render;
    const paper = render.paper;
    const paperScale = Scale.modelToCanvas(this.item.position, options);

    let shiftY = 0;
    this.paths = [];
    const rows = getTextContentRows(this.item.content);

    if (!rows) {
      console.log('No valid editorState, skipping render');
      return;
    }

    rows.forEach((textNodes) => {
      let shiftX = 0;
      const row: Array<RaphaelBaseElement> = [];

      if (textNodes.length === 0) {
        const path = paper.text(paperScale.x, paperScale.y, '\u00a0').attr({
          font: options.font,
          'font-size': options.fontszInPx,
          'text-anchor': 'start',
          fill: '#000000',
        });
        path.node.dataset.testid = 'text-label';
        path.node.dataset.textId = String(
          restruct.molecule.texts.keyOf(this.item),
        );
        path.translateAbs(0, shiftY);
        row.push(path);
      } else {
        textNodes.forEach((textNode) => {
          const styles = getTextNodeStyles(
            textNode,
            options.fontszInPx,
            options.fontszsubInPx,
          );
          const text = normalizeTextWhitespace(textNode.text) || '\u00a0';

          const path = paper.text(paperScale.x, paperScale.y, text).attr({
            font: options.font,
            'font-size': options.fontszInPx,
            'text-anchor': 'start',
            fill: '#000000',
            ...styles,
          });
          path.node.dataset.testid = 'text-label';
          path.node.dataset.textId = String(
            restruct.molecule.texts.keyOf(this.item),
          );
          path.translateAbs(shiftX, shiftY + (styles.shiftY || 0));
          removeFirstLineVerticalShift(path.node);
          row.push(path);
          shiftX += path.getBBox().width;
        });
      }

      this.paths.push(row);

      const { p0, p1 } = this.getRelBox([row]);
      shiftY += Math.abs(Vec2.diff(p0, p1).y);
    });

    this.item.setPos(this.getReferencePoints());

    render.ctab.addReObjectPath(
      LayerMap.data,
      this.visel,
      flatten(this.paths),
      undefined,
      true,
    );
  }
}

export default ReText;
