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

import { CoordinateTransformation } from 'ketcher-core';
import type { Editor } from '../../Editor';
import SelectTool from './select';
import type { SelectMode } from './select.types';
import { StereoLabelMoveTool } from './stereoLabelMoveTool';

/**
 * The Select tool, plus dragging of stereo labels. Each pointer event goes to
 * the label first and reaches the Select tool only if no label took it.
 * It stays a SelectTool, so `instanceof SelectTool` checks keep working.
 */
export class StereoLabelSelectTool extends SelectTool {
  private readonly stereoLabelMoveTool: StereoLabelMoveTool;
  private readonly labelEditor: Editor;

  constructor(editor: Editor, mode: SelectMode) {
    super(editor, mode);
    this.labelEditor = editor;
    this.stereoLabelMoveTool = new StereoLabelMoveTool(editor);
  }

  mousedown(event: PointerEvent) {
    // A stereo label wins over the atom or bond drawn under it.
    if (this.stereoLabelMoveTool.mousedown(this.toModel(event))) {
      this.isMouseDown = true;
      return;
    }
    super.mousedown(event);
  }

  mousemove(event: PointerEvent) {
    // Drag a label, or hover one while no select drag or lasso is running
    // (both only exist while the button is down).
    const isLabelTurn =
      this.stereoLabelMoveTool.isDragging() || !this.isMouseDown;
    if (
      isLabelTurn &&
      this.stereoLabelMoveTool.mousemove(this.toModel(event))
    ) {
      return true;
    }
    return super.mousemove(event);
  }

  mouseup(event: PointerEvent) {
    if (this.stereoLabelMoveTool.mouseup()) {
      this.isMouseDown = false;
      return;
    }
    super.mouseup(event);
  }

  mouseleave() {
    this.stereoLabelMoveTool.mouseLeaveClientArea();
    super.mouseleave();
  }

  /**
   * Events stop reaching the tool once the pointer leaves the canvas, so a
   * stereo label drag ends here and keeps what was dragged so far.
   */
  mouseLeaveClientArea() {
    if (this.stereoLabelMoveTool.isDragging()) {
      this.isMouseDown = false;
    }
    this.stereoLabelMoveTool.mouseLeaveClientArea();
  }

  /**
   * Called on tool switch, undo and redo. Reverts an unfinished stereo label
   * drag; it never commits one, because that would cut the redo stack.
   */
  cancel() {
    this.stereoLabelMoveTool.cancel();
  }

  private toModel(event: PointerEvent) {
    return CoordinateTransformation.pageToModel(event, this.labelEditor.render);
  }
}
