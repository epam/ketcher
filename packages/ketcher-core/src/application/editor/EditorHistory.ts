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

import { Command } from 'domain/entities/Command';
import type { CoreEditor } from './Editor';
import { assert } from 'utilities';
import { ketcherProvider } from 'application/ketcherProvider';
import { EditorHistoryAction } from './EditorHistoryAction';
import { SequenceIdsResetOperation } from './operations/monomer/SequenceIdsResetOperation';
const HISTORY_SIZE = 32; // put me to options

export type HistoryOperationType = 'undo' | 'redo';

type HistorySnapshot = Readonly<{
  historyPointer: number;
  historyStackLength: number;
}>;

export class EditorHistory {
  private static readonly instances = new WeakMap<CoreEditor, EditorHistory>();

  static getInstance(editor: CoreEditor): EditorHistory {
    let instance = this.instances.get(editor);
    if (!instance) {
      instance = new EditorHistory(editor);
      this.instances.set(editor, instance);
    }
    return instance;
  }

  private readonly commands: Command[] = [];
  private pointer = 0;
  private snapshot?: HistorySnapshot;
  editor!: CoreEditor;

  constructor(editor: CoreEditor) {
    this.editor = editor;
  }

  subscribe = (listener: () => void) => {
    const changeEvent = ketcherProvider.getKetcher(
      this.editor.ketcherId,
    )?.changeEvent;

    this.editor.events.modelChange.add(listener);
    changeEvent?.add(listener);

    return () => {
      this.editor.events.modelChange.remove(listener);
      changeEvent?.remove(listener);
    };
  };

  getSnapshot = (): HistorySnapshot => {
    const historyPointer = this.historyPointer;
    const historyStackLength = this.historyStack.length;

    if (
      !this.snapshot ||
      this.snapshot.historyPointer !== historyPointer ||
      this.snapshot.historyStackLength !== historyStackLength
    ) {
      this.snapshot = Object.freeze({ historyPointer, historyStackLength });
    }

    return this.snapshot;
  };

  private get moleculesEditor() {
    return ketcherProvider.getKetcher(this.editor.ketcherId)?.editor;
  }

  private performCommand(command: Command, operation: HistoryOperationType) {
    this.editor.flushPendingDragRender();
    if (operation === 'undo') {
      command.invert(this.editor.renderersContainer);
    } else {
      command.execute(this.editor.renderersContainer);
    }
    const turnOffSelectionCommand =
      this.editor?.drawingEntitiesManager.unselectAllDrawingEntities();
    this.editor?.renderersContainer.update(turnOffSelectionCommand);
    // Dispatch after the model has been re-applied so subscribers observe the
    // up-to-date structure.
    this.editor.events.modelChange.dispatch();
  }

  get historyStack() {
    return this.moleculesEditor?.historyStack ?? this.commands;
  }

  get historyPointer() {
    return this.moleculesEditor?.historyPtr ?? this.pointer;
  }

  update(command: Command, shouldMergeWithLatestHistoryCommand?: boolean) {
    const resetSequenceIds = SequenceIdsResetOperation.forCommand(command);
    if (resetSequenceIds) {
      command.addOperation(resetSequenceIds);
      resetSequenceIds.execute(this.editor.renderersContainer);
      this.editor.renderersContainer.runPostRenderMethods();
    }
    const latestCommand = this.previousCommand;
    if (
      shouldMergeWithLatestHistoryCommand &&
      latestCommand &&
      this.historyPointer === this.historyStack.length
    ) {
      latestCommand.merge(command);
    } else if (this.moleculesEditor) {
      this.moleculesEditor.addHistoryAction(
        new EditorHistoryAction(
          () => this.performCommand(command, 'undo'),
          () => this.performCommand(command, 'redo'),
          command,
        ),
      );
    } else {
      this.commands.splice(this.pointer, HISTORY_SIZE + 1, command);
      if (this.commands.length > HISTORY_SIZE) {
        this.commands.shift();
      }
      this.pointer = this.commands.length;
    }
    if (!this.moleculesEditor || this.previousCommand !== command) {
      ketcherProvider.getKetcher(this.editor.ketcherId)?.changeEvent.dispatch();
    }
    // Fire a dedicated model-change signal only when something actually
    // changed, so a no-op command doesn't trigger needless macromolecule
    // properties recalculation.
    if (command.operations.length > 0) {
      this.editor.events.modelChange.dispatch();
    }
  }

  undo() {
    if (this.historyPointer === 0) {
      return;
    }
    if (this.moleculesEditor) {
      this.moleculesEditor.undo();
      return;
    }
    ketcherProvider.getKetcher(this.editor.ketcherId)?.changeEvent.dispatch();
    assert(this.editor);

    this.pointer--;
    this.performCommand(this.commands[this.pointer], 'undo');
  }

  redo() {
    if (this.historyPointer === this.historyStack.length) {
      return;
    }
    if (this.moleculesEditor) {
      this.moleculesEditor.redo();
      return;
    }
    ketcherProvider.getKetcher(this.editor.ketcherId)?.changeEvent.dispatch();
    assert(this.editor);

    const lastCommand = this.commands[this.pointer];
    this.performCommand(lastCommand, 'redo');
    this.pointer++;
  }

  public get previousCommand() {
    const entry = this.historyStack[this.historyPointer - 1];
    if (entry instanceof EditorHistoryAction) {
      return entry.command;
    }
    return entry instanceof Command ? entry : undefined;
  }

  destroy() {
    EditorHistory.instances.delete(this.editor);
  }
}
