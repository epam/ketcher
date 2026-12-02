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
import { Scale } from 'domain/helpers';
import type { Element, RaphaelBaseElement, RaphaelPaper } from 'raphael';
import type { Render } from '../raphaelRender';
import type { RenderOptionStyles, RenderOptions } from '../render.types';

export interface SerializedTextNode {
  detail?: number;
  format: number;
  mode?: string;
  style: string;
  text: string;
  type: string;
  version?: number;
  font?: string;
}

export interface SerializedParagraphNode {
  children: Array<SerializedTextNode | { type: string }>;
  direction?: string;
  format?: string | number;
  indent?: number;
  type: string;
  version?: number;
  textFormat?: number;
  textStyle?: string;
}

export interface SerializedRootNode {
  children: Array<SerializedParagraphNode>;
  direction?: string;
  format?: string | number;
  indent?: number;
  type: string;
  version?: number;
}

export interface SerializedEditorState {
  root: SerializedRootNode;
}

type TextStyles = RenderOptionStyles & { shiftY?: number };

const BOLD_FLAG = 1;
const ITALIC_FLAG = 2;
const SUBSCRIPT_FLAG = 32;
const SUPERSCRIPT_FLAG = 64;

const SCALE = 40; // from ketcher-core

function normalizeTextWhitespace(text: string): string {
  return text
    .split(/([^\S\r\n]+)/)
    .map((part, index) =>
      index % 2 === 1 ? '\u00a0'.repeat(part.length) : part,
    )
    .join('');
}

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
    let previousRowBottom: number | undefined;
    this.paths = [];
    // TODO: create parser in ketcher-core package

    let editorState: SerializedEditorState | undefined;
    try {
      if (this.item.content) {
        const parsed = JSON.parse(this.item.content);
        // Support Lexical format only (convert at import time).
        if (parsed?.root) {
          editorState = parsed as SerializedEditorState;
        } else {
          console.warn(
            'Unsupported editor state format in text content; expected Lexical JSON.',
          );
        }
      }
    } catch (error) {
      console.error('Error processing text content:', error);
    }

    if (!editorState?.root) {
      console.log('No valid editorState, skipping render');
      return;
    }

    const paragraphs = editorState.root.children.filter(
      (child) => child.type === 'paragraph',
    );
    // Keep legacy positioning unless a fragment requires multiline layout.
    const hasEmbeddedLineBreak = paragraphs.some((paragraph) =>
      paragraph.children.some(
        (child) =>
          child.type === 'text' &&
          'text' in child &&
          typeof child.text === 'string' &&
          /[\r\n]/.test(child.text),
      ),
    );

    paragraphs.forEach((paragraph: SerializedParagraphNode) => {
      const textNodes = paragraph.children.filter(
        (child): child is SerializedTextNode => child.type === 'text',
      );
      let shiftX = 0;
      let row: Array<RaphaelBaseElement> = [];
      let emptyLineStyles: TextStyles = {};

      const addText = (text: string, styles: TextStyles = {}) => {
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
        row.push(path);
        shiftX += path.getBBox().width;
      };

      const finishRow = () => {
        if (row.length === 0) addText('\u00a0', emptyLineStyles);
        let { p0, p1 } = this.getRelBox([row]);
        if (previousRowBottom === undefined && hasEmbeddedLineBreak) {
          const anchorShift = paperScale.y - p0.y;
          row.forEach((path) => path.translateAbs(0, anchorShift));
          shiftY += anchorShift;
          ({ p0, p1 } = this.getRelBox([row]));
        }
        const overlap =
          !hasEmbeddedLineBreak || previousRowBottom === undefined
            ? 0
            : Math.max(0, previousRowBottom - p0.y);
        if (overlap > 0) {
          row.forEach((path) => path.translateAbs(0, overlap));
          shiftY += overlap;
          ({ p0, p1 } = this.getRelBox([row]));
        }
        this.paths.push(row);
        previousRowBottom = p1.y;
        shiftY += Math.abs(Vec2.diff(p0, p1).y);
        shiftX = 0;
        row = [];
      };

      textNodes.forEach((textNode: SerializedTextNode) => {
        const styles = this.getStylesFromTextNode(textNode, options);
        emptyLineStyles = this.getStylesFromTextNode(
          {
            ...textNode,
            format: textNode.format & ~(SUBSCRIPT_FLAG | SUPERSCRIPT_FLAG),
          },
          options,
        );
        const lines = normalizeTextWhitespace(textNode.text).split(
          /\r\n|\r|\n/,
        );
        lines.forEach((line, index) => {
          if (index > 0) finishRow();
          if (line) addText(line, styles);
        });
      });

      finishRow();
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

  getStylesFromTextNode(
    textNode: SerializedTextNode,
    options: RenderOptions,
  ): TextStyles {
    const styles: TextStyles = {};
    const format = textNode.format || 0;

    // Parse font-size from style string
    let customFontSize: number | undefined;
    if (textNode.style) {
      const fontSizeMatch = /font-size:\s*(\d+(?:\.\d+)?)px/.exec(
        textNode.style,
      );
      if (fontSizeMatch) {
        customFontSize = Number.parseFloat(fontSizeMatch[1]);
        styles['font-size'] = customFontSize + 'px';
      }
    }

    if (format & BOLD_FLAG) {
      styles['font-weight'] = 'bold';
    }

    if (format & ITALIC_FLAG) {
      styles['font-style'] = 'italic';
    }

    const fontsz = customFontSize ?? options.fontszInPx;
    const fontszsub = (customFontSize ?? options.fontszsubInPx) * 0.5;

    if (format & SUBSCRIPT_FLAG) {
      styles['font-size'] = fontszsub + 'px';
      styles.shiftY = fontsz / 4;
    }

    if (format & SUPERSCRIPT_FLAG) {
      styles['font-size'] = fontszsub + 'px';
      styles.shiftY = -fontsz / 3;
    }

    return styles;
  }
}

export default ReText;
