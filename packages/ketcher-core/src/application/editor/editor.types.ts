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

import type { Action } from './actions/action';
import type {
  MonomerCreationState,
  Render,
  RenderOptions,
} from 'application/render';
import type { Struct } from 'domain/entities/struct';
import type { AtomAttributes } from 'domain/entities/atom';
import type { selectionKeys } from './shared/constants';
import type { PipelineSubscription, Subscription } from 'subscription';
import type { IRnaPreset, RnaPhosphatePosition } from './tools/Tool';
import type {
  MonomerOrAmbiguousType,
  AttachmentPointName,
  MonomerItemType,
} from 'domain/types';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { LayoutMode } from 'application/editor/modes/types';
import type { PolymerBond } from 'domain/entities/PolymerBond';

export type MonomerCreationWizardRequest = {
  mode: 'create' | 'instance' | 'all' | 'library' | 'duplicate';
  monomer?: BaseMonomer;
  libraryItem?: MonomerItemType;
};

export type RnaPresetComponentInitialValues = {
  // Detached component data; AP atom IDs belong to monomerItem.struct.
  monomerItem: MonomerItemType;
  assignedAttachmentPoints: ReadonlyMap<
    AttachmentPointName,
    readonly [number, number]
  >;
};

export type RnaPresetComposition<T> = { sugar: T } & (
  | {
      base: T;
      phosphate?: never;
      phosphatePosition?: never;
    }
  | {
      base?: T;
      phosphate: T;
      phosphatePosition: RnaPhosphatePosition;
    }
);

export type RnaPresetWizardSource = {
  /** Stable library identity, independent of the displayed preset Code. */
  id: string;
  properties: Omit<
    IRnaPreset,
    'id' | 'base' | 'sugar' | 'phosphate' | 'phosphatePosition' | 'connections'
  > & { name: string };
};

export type RnaPresetCanvasTarget =
  | {
      editorType: EditorType.Micromolecules;
      sgroupIds: RnaPresetComposition<number>;
    }
  | {
      editorType: EditorType.Macromolecules;
      monomerIds: RnaPresetComposition<BaseMonomer['id']>;
    };

export type RnaPresetCreationWizardRequest = {
  kind: 'preset';
  initialValues: RnaPresetComposition<RnaPresetComponentInitialValues>;
} & (
  | {
      origin: 'canvas';
      mode: 'create';
      sourcePreset?: never;
      targets: readonly [RnaPresetCanvasTarget];
    }
  | {
      origin: 'canvas';
      mode: 'instance';
      sourcePreset: RnaPresetWizardSource;
      targets: readonly [RnaPresetCanvasTarget];
    }
  | {
      origin: 'canvas';
      mode: 'all';
      sourcePreset: RnaPresetWizardSource;
      targets: readonly [RnaPresetCanvasTarget, ...RnaPresetCanvasTarget[]];
    }
  | {
      origin: 'library';
      mode: 'library';
      sourcePreset: RnaPresetWizardSource;
      targets: readonly RnaPresetCanvasTarget[];
    }
  | {
      origin: 'library';
      mode: 'duplicate';
      sourcePreset: RnaPresetWizardSource;
      targets: readonly [];
    }
);

export type CreateBondViaModalPayload = {
  firstMonomer: BaseMonomer;
  secondMonomer: BaseMonomer;
  firstSelectedAttachmentPoint: AttachmentPointName;
  secondSelectedAttachmentPoint: AttachmentPointName;
  polymerBond?: PolymerBond;
  isReconnection?: boolean;
  initialFirstMonomerAttachmentPoint?: AttachmentPointName;
  initialSecondMonomerAttachmentPoint?: AttachmentPointName;
};

export type CreateInsertionBondsViaModalPayload = {
  leftMonomer: BaseMonomer;
  newMonomer: BaseMonomer;
  rightMonomer: BaseMonomer;
  leftAp: AttachmentPointName;
  leftNewAp: AttachmentPointName;
  rightNewAp: AttachmentPointName;
  rightAp: AttachmentPointName;
};

export type SelectLayoutModePayload =
  LayoutMode | { mode: LayoutMode; mergeWithLatestHistoryCommand: boolean };

export type EditMonomerVariant = 'single' | 'identical' | 'non-identical';

export interface EditMonomerPayload {
  fgIds: number[];
  variant: EditMonomerVariant;
}

export type EditorSelection = Partial<
  Record<(typeof selectionKeys)[number], number[]>
> & {
  enhancedFlags?: number[];
};
export type FloatingToolsParams = {
  visible?: boolean;
  rotateHandlePosition?: { x: number; y: number };
};

export type EditorOptions = Partial<
  RenderOptions & {
    viewOnlyMode: boolean;
  }
>;

export enum EditorType {
  Micromolecules = 0,
  Macromolecules = 1,
}

export type EditorSubscriber<T = unknown> = {
  handler: (data?: T) => void;
};

export interface RotateController {
  isRotating: boolean;
  rerender: () => void;
  revert: () => void;
  clean: () => void;
  updateFloatingToolsPosition: () => void;
}

export interface Editor {
  centerViewportAccordingToStruct(): unknown;
  isDitrty: () => boolean;
  setOrigin: () => void;
  struct: (
    struct?: Struct,
    shouldCenterStruct?: boolean,
    x?: number,
    y?: number,
    ignoreHistory?: boolean,
  ) => Struct;
  structToAddFragment: (struct: Struct, x?: number, y?: number) => Struct;
  subscribe: <T = unknown>(
    eventName: string,
    handler: (data?: T) => void,
  ) => EditorSubscriber<T>;
  unsubscribe: <T = unknown>(
    eventName: string,
    subscriber: EditorSubscriber<T>,
  ) => void;
  selection: (
    argument?: EditorSelection | 'all' | null,
  ) => EditorSelection | null;
  undo: () => void;
  redo: () => void;
  historyStack: Action[];
  historyPtr: number;
  addHistoryAction: (action: Action) => void;
  clear: (ignoreHistory?: boolean) => void;
  clearHistory: () => void;
  options(): RenderOptions;
  options(value: EditorOptions): void;
  setOptions: (options: string) => void;
  zoom: (value?: number) => number | undefined;
  structSelected: () => Struct;
  explicitSelected: () => EditorSelection;
  centerStruct: () => void;
  zoomAccordingContent: (struct: Struct) => void;
  errorHandler: ((message: string) => void) | null;
  event: {
    message: Subscription;
    tooltip: Subscription;
    elementEdit: PipelineSubscription<
      unknown,
      Promise<Partial<AtomAttributes>>
    >;
    bondEdit: PipelineSubscription;
    zoomIn: PipelineSubscription;
    zoomOut: PipelineSubscription;
    rgroupEdit: PipelineSubscription;
    sgroupEdit: PipelineSubscription;
    sdataEdit: PipelineSubscription;
    quickEdit: PipelineSubscription;
    attachEdit: PipelineSubscription;
    removeFG: PipelineSubscription;
    editMonomer: PipelineSubscription;
    change: Subscription;
    selectionChange: PipelineSubscription;
    aromatizeStruct: PipelineSubscription;
    dearomatizeStruct: PipelineSubscription;
    enhancedStereoEdit: PipelineSubscription;
    confirm: PipelineSubscription;
    showInfo: PipelineSubscription;
    apiSettings: PipelineSubscription;
    cursor: Subscription;
    updateFloatingTools: Subscription<FloatingToolsParams>;
    monomerWizardStateChange: Subscription<boolean>;
  };
  update: (
    action: Action | true,
    shouldIgnoreHistory?: boolean,
    options?: { resizeCanvas: boolean },
  ) => void;
  render: Render;
  rotateController: RotateController;
  macromoleculeConvertionError: string | null | undefined;
  setMacromoleculeConvertionError: (errorMessage: string) => void;
  clearMacromoleculeConvertionError: () => void;
  serverSettings: object;
  focusCliparea: () => void;
  closeMonomerCreationWizard: () => void;
  openMonomerCreationWizardFromMacro: (
    request: MonomerCreationWizardRequest | RnaPresetCreationWizardRequest,
    onFinish: (
      isCanvasSaved: boolean,
      completePreset?: () => void,
    ) => void | Promise<void>,
  ) => void;
  ketcherId: string;
  isMonomerCreationWizardActive: boolean;
  monomerCreationState: MonomerCreationState;
}

export type LibraryItemDragState = {
  item: IRnaPreset | MonomerOrAmbiguousType;
  position: {
    x: number;
    y: number;
  };
} | null;

/**
Identifies a specific free attachment point on a monomer.
Used to track drag-over hover targets during library-item drag operations.
*/
export type AttachmentPointTarget = {
  monomer: BaseMonomer;
  attachmentPointName: AttachmentPointName;
};
