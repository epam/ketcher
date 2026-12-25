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

import { Action, StereoLabelMove, type Vec2 } from 'ketcher-core';
import type { Element } from 'raphael';
import type { Editor } from '../../Editor';
import closest from '../../shared/closest';
import type { StereoLabelTarget } from '../../shared/closest.types';

type LabelDrag = {
  target: StereoLabelTarget;
  start: Vec2;
  // Inverse of the previewed move: performing it reverts the preview.
  preview: Action | null;
};

type HoverStroke = {
  rectangle: Element;
  stroke: unknown;
  strokeWidth: unknown;
};

/**
 * Drags a stereo label for the select tool. Each method takes the pointer in
 * model coordinates and returns true when it handled the event.
 */
export class StereoLabelMoveTool {
  private drag: LabelDrag | null = null;
  private hovered: StereoLabelTarget | null = null;
  private hoverStroke: HoverStroke | null = null;

  constructor(private readonly editor: Editor) {}

  isDragging(): boolean {
    return this.drag !== null;
  }

  mousedown(pos: Vec2): boolean {
    const target = this.findAt(pos);
    if (!target) return false;
    this.drag = { target, start: pos, preview: null };
    this.setHovered(target);
    return true;
  }

  /** Previews the drag, or else updates the hover. */
  mousemove(pos: Vec2): boolean {
    if (!this.drag) {
      return this.setHovered(this.findAt(pos));
    }

    const restruct = this.editor.render.ctab;
    this.drag.preview?.perform(restruct);
    const { owner, id, kind } = this.drag.target;
    const move = new Action([
      new StereoLabelMove(owner, id, kind, pos.sub(this.drag.start)),
    ]);
    this.drag.preview = move.perform(restruct);
    this.editor.update(this.drag.preview, true);
    this.highlight();
    return true;
  }

  /** Ends the drag and adds it to history. A click adds nothing. */
  mouseup(): boolean {
    if (!this.drag) return false;
    const { preview } = this.drag;
    this.drag = null;
    if (preview) {
      this.editor.update(preview);
    }
    return true;
  }

  /**
   * The pointer left the canvas: keep what was dragged so far and stop.
   * Without this the label keeps following the pointer.
   */
  mouseLeaveClientArea(): void {
    this.mouseup();
    this.setHovered(null);
  }

  /**
   * Reverts an unfinished drag without history. Undo and redo call this too,
   * so it must not commit: that would cut the redo stack.
   */
  cancel(): void {
    const preview = this.drag?.preview;
    this.drag = null;
    if (preview) {
      this.editor.update(preview.perform(this.editor.render.ctab), true);
    }
    this.setHovered(null);
  }

  private findAt(pos: Vec2): StereoLabelTarget | null {
    return closest.stereoLabel(this.editor.render.ctab, pos);
  }

  private setHovered(target: StereoLabelTarget | null): boolean {
    // An atom can show both labels, so the kind tells them apart.
    const isSame =
      target?.owner === this.hovered?.owner &&
      target?.id === this.hovered?.id &&
      target?.kind === this.hovered?.kind;
    if (!isSame) {
      this.unhighlight();
      this.hovered = target;
      this.highlight();
    }

    const canvas = this.editor.render.paper.canvas;
    if (target) {
      // Clear the atom or bond hover under the label.
      this.editor.hover(null);
      canvas.setAttribute('cursor', 'move');
    } else if (!isSame) {
      canvas.removeAttribute('cursor');
    }
    return target !== null;
  }

  // A redraw replaces the label rectangle, so this runs after each preview.
  private highlight(): void {
    const rectangle = this.getRectangle(this.hovered);
    if (!rectangle) return;
    if (this.hoverStroke?.rectangle !== rectangle) {
      this.hoverStroke = {
        rectangle,
        stroke: rectangle.attr('stroke'),
        strokeWidth: rectangle.attr('stroke-width'),
      };
    }
    const { hoverStyle } = this.editor.render.options;
    rectangle.attr({
      stroke: hoverStyle.stroke,
      'stroke-width': hoverStyle['stroke-width'],
    });
  }

  private unhighlight(): void {
    if (!this.hoverStroke) return;
    const { rectangle, stroke, strokeWidth } = this.hoverStroke;
    this.hoverStroke = null;
    // A redrawn label already has a fresh rectangle; restore only the live one.
    if (rectangle !== this.getRectangle(this.hovered)) return;
    rectangle.attr({ stroke, 'stroke-width': strokeWidth });
  }

  private getRectangle(target: StereoLabelTarget | null): Element | undefined {
    if (!target) return undefined;
    const { ctab } = this.editor.render;
    if (target.owner === 'bonds') {
      return ctab.bonds.get(target.id)?.cip?.rectangle;
    }
    const reAtom = ctab.atoms.get(target.id);
    const label = target.kind === 'enhanced' ? reAtom?.stereo : reAtom?.cip;
    return label?.rectangle;
  }
}
