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

import {
  type Editor as KetcherEditor,
  type EditorSubscriber,
  type FloatingToolsParams,
  type IKetAttachmentPoint,
  type IKetTemplateConnection,
  type IKetMonomerTemplate,
  type MonomerCreationInitialValues,
  type MonomerCreationState,
  type MonomerItemType,
  type Pool,
  type ReStruct,
  type RenderOptions,
  type ViewBox,
  type SGroupAttachmentPoint,
  type RnaPresetComponentKey,
  type ComponentStructureUpdateData,
  type BaseMonomer,
  type MonomerCreationWizardRequest,
  type RnaPresetCreationWizardRequest,
  type RnaComponentAttachmentPoints,
  type Command,
  CoreAtom,
  MonomerMicromolecule,
  provideEditorInstance,
  Action,
  EditorHistory,
  Atom,
  AtomLabel,
  AttachmentPointName,
  Bond,
  Coordinates,
  Elements,
  fillNaturalAnalogueForPhosphateAndSugar,
  fromAtomsAttributes,
  fromBondAddition,
  fromDescriptorsAlign,
  fromMultipleMove,
  fromNewCanvas,
  fromPaste,
  fromSgroupAddition,
  genericsList,
  getAttachmentPointLabel,
  getAttachmentPointLabelWithBinaryShift,
  getAttachmentPointNumberFromLabel,
  getHELMClassByKetMonomerClass,
  getNextFreeAttachmentPoint,
  getMonomerTemplateReferenceFromMonomerItem,
  IMAGE_KEY,
  isSingleRGroupAttachmentPoint,
  KetcherLogger,
  ketcherProvider,
  KetSerializer,
  KetTemplateType,
  KetConnectionType,
  MacromoleculesConverter,
  monomerFactory,
  MULTITAIL_ARROW_KEY,
  notifyRenderComplete,
  normalizeMonomerAtomsPositions,
  Pile,
  provideEditorSettings,
  Render,
  Scale,
  setMonomerTemplatePrefix,
  SGroup,
  Struct,
  Vec2,
  OperationType,
  CoordinateTransformation,
  AssignLeavingGroupAtomOperation,
  MarkAsRnaComponentOperation,
  RemoveAttachmentPointOperation,
  ReassignAttachmentPointOperation,
  ReassignLeavingAtomOperation,
  AssignAttachmentAtomOperation,
  getKetRef,
  setMonomerGroupTemplatePrefix,
  KetMonomerClass,
  MonomerCreationComponentStructureUpdateEvent,
  LayerMap,
  Visel,
  paperPathFromSVGElement,
  assert,
} from 'ketcher-core';
import {
  DOMSubscription,
  PipelineSubscription,
  Subscription,
} from 'subscription';

import closest from './shared/closest';
import type { SelectedItems, SkipItem } from './shared/closest.types';
import type {
  BondEditResult,
  EditorCursor,
  EditorMessage,
  EditorTooltip,
  ElementEditResult,
  EnhancedStereoEditParams,
  RemoveFGParams,
  RGroupEditResult,
  SGroupDialogResult,
} from './Editor.types';
import { type ChangeEventData, customOnChangeHandler } from './utils';
import { isEqual } from 'lodash/fp';
import { toolsMap } from './tool';
import { Highlighter } from './highlighter';
import { setFunctionalGroupsTooltip } from './utils/functionalGroupsTooltip';
import type { ContextMenuInfo } from '../ui/views/components/ContextMenu/contextMenu.types';
import { HoverIcon } from './HoverIcon';
import RotateController from './tool/rotate-controller';
import type {
  HoverTarget,
  Tool,
  ToolConstructorInterface,
  ToolEventHandlerName,
} from './tool/Tool';
import { getSelectionMap, getStructCenter } from './utils/structLayout';
import { createMonomerCreationWizardZoomCalculator } from './utils/monomerCreationWizardZoom';
import { isNumber } from 'lodash';
import paperjs from 'paper';
import {
  getEditAllInstancesInitialValues,
  getEditInstanceInitialValues,
  getLibraryEditInitialValues,
  isSameMonomerType,
} from '../ui/views/components/MonomerCreationWizard/MonomerCreationWizard.utils';
import { prepareRnaPresetWizard } from '../ui/views/components/MonomerCreationWizard/MonomerCreationWizard.preset';
import type { PreparedRnaPresetSave } from '../ui/views/components/MonomerCreationWizard/MonomerCreationWizard.presetSave';
import { prepareRnaPresetCanvas } from '../ui/views/components/MonomerCreationWizard/MonomerCreationWizard.presetCanvas';
import { saveLibraryPreset } from '../ui/views/components/MonomerCreationWizard/MonomerCreationWizard.library';
import { KETCHER_ROOT_NODE_CSS_SELECTOR } from '../../constants';

const SCALE = provideEditorSettings().microModeScale;
const HISTORY_SIZE = 32; // put me to options

const structObjects: Array<keyof typeof ReStruct.maps> = [
  'atoms',
  'attachmentGroups',
  'bonds',
  'frags',
  'sgroups',
  'sgroupData',
  'rgroups',
  'rxnArrows',
  'rxnPluses',
  'enhancedFlags',
  'simpleObjects',
  'texts',
  'rgroupAttachmentPoints',
  IMAGE_KEY,
  MULTITAIL_ARROW_KEY,
];

const highlightTargets = [
  'atoms',
  'attachmentGroups',
  'bonds',
  'rxnArrows',
  'rxnPluses',
  'functionalGroups',
  'frags',
  'merge',
  'rgroups',
  'rgroupAttachmentPoints',
  'sgroups',
  'sgroupData',
  'enhancedFlags',
  'simpleObjects',
  'texts',
  IMAGE_KEY,
  MULTITAIL_ARROW_KEY,
];
function selectStereoFlagsIfNecessary(
  atoms: Pool<Atom>,
  explicitlySelectedAtoms: number[],
): number[] {
  const fragmentToAtoms: Map<number, number[]> = new Map();
  atoms.forEach((atom, atomId) => {
    const atomFragment = atom.fragment;
    if (atomFragment === -1) {
      return;
    }

    const currentAtoms = fragmentToAtoms.get(atomFragment) ?? [];
    const updatedAtoms = [...currentAtoms, atomId];
    fragmentToAtoms.set(atomFragment, updatedAtoms);
  });

  let stereoFlags: number[] = [];
  fragmentToAtoms.forEach((fragmentAtoms, fragmentId) => {
    const shouldSelectStereoFlag = fragmentAtoms.every((atomId) =>
      explicitlySelectedAtoms.includes(atomId),
    );

    if (shouldSelectStereoFlag) {
      stereoFlags = [...stereoFlags, fragmentId];
    }
  });

  return stereoFlags;
}

export interface Selection {
  atoms?: Array<number>;
  attachmentGroups?: Array<number>;
  bonds?: Array<number>;
  frags?: Array<number>;
  sgroups?: Array<number>;
  sgroupData?: Array<number>;
  rgroups?: Array<number>;
  enhancedFlags?: Array<number>;
  rxnPluses?: Array<number>;
  rxnArrows?: Array<number>;
  simpleObjects?: Array<number>;
  texts?: Array<number>;
  rgroupAttachmentPoints?: Array<number>;
  [IMAGE_KEY]?: Array<number>;
  [MULTITAIL_ARROW_KEY]?: Array<number>;
}

export type FinishNewMonomersCreationOptions = {
  rnaPresetName?: string;
  phosphatePosition?: '3' | '5';
  presetSave?: PreparedRnaPresetSave;
  isPresetSaveCurrent?: () => boolean;
};

type EditableSGroupMonomer = {
  monomer?: {
    monomerItem?: {
      label?: string;
      expanded?: boolean;
      props?: {
        MonomerClass?: KetMonomerClass;
        MonomerCode?: string;
        MonomerName?: string;
      };
    };
  };
};

type MonomerExternalBond = {
  bond: Bond;
  targetEndpoint: 'begin' | 'end';
  attachmentPointNumber?: number;
};

type SaveNewMonomerData = {
  type: KetMonomerClass;
  symbol: string;
  name: string;
  naturalAnalogue: string;
  modificationTypes?: string[];
  aliasHELM: string;
  aliasBILN: string;
  hidden?: boolean;
  structure: Struct;
  attachmentPoints: Map<AttachmentPointName, [number, number]>;
  source?: {
    monomerItem: MonomerItemType;
    atomIdMap: ReadonlyMap<number, number>;
  };
};

export type FinishNewMonomersCreationData = {
  monomer: BaseMonomer;
  monomerTemplate: IKetMonomerTemplate;
  monomerRef: string;
  monomerStructureInWizard: Selection;
  atomIdMap: Map<number, number>;
};

class Editor implements KetcherEditor {
  ketcherId: string;
  #origin?: Action | null;
  render: Render;
  private readonly getMonomerCreationWizardZoom =
    createMonomerCreationWizardZoomCalculator();
  _selection: Selection | null;
  _tool: Tool | null;
  historyStack: Action[];
  historyPtr: number;
  errorHandler: ((message: string) => void) | null;
  highlights: Highlighter;
  hoverIcon: HoverIcon;
  lastCursorPosition: { x: number; y: number };
  contextMenu: ContextMenuInfo;
  rotateController: RotateController;
  event: {
    message: Subscription<EditorMessage>;
    tooltip: Subscription<EditorTooltip | undefined>;
    elementEdit: PipelineSubscription<unknown, Promise<ElementEditResult>>;
    zoomIn: PipelineSubscription;
    zoomOut: PipelineSubscription;
    zoomChanged: PipelineSubscription;
    bondEdit: PipelineSubscription<Bond[], Promise<BondEditResult>>;
    rgroupEdit: PipelineSubscription<unknown, Promise<RGroupEditResult>>;
    sgroupEdit: PipelineSubscription<unknown, Promise<SGroupDialogResult>>;
    sdataEdit: PipelineSubscription;
    quickEdit: PipelineSubscription;
    attachEdit: PipelineSubscription;
    removeFG: PipelineSubscription<RemoveFGParams, Promise<unknown>>;
    editMonomer: PipelineSubscription;
    change: Subscription;
    selectionChange: PipelineSubscription;
    aromatizeStruct: PipelineSubscription;
    dearomatizeStruct: PipelineSubscription;
    enhancedStereoEdit: PipelineSubscription<
      EnhancedStereoEditParams,
      Promise<string | null>
    >;
    confirm: PipelineSubscription;
    showInfo: PipelineSubscription;
    apiSettings: PipelineSubscription;
    cursor: Subscription<EditorCursor>;
    updateFloatingTools: Subscription<FloatingToolsParams>;
    monomerWizardStateChange: Subscription<boolean>;
  };

  public serverSettings: Record<string, unknown> = {};

  lastEvent: Event | null;
  macromoleculeConvertionError: string | null | undefined;

  constructor(
    ketcherId: string,
    clientArea: HTMLElement,
    options?: Record<string, unknown>,
    serverSettings?: Record<string, unknown>,
    prevEditor?: KetcherEditor,
  ) {
    this.render = new Render(
      clientArea,
      {
        microModeScale: SCALE,
        ...options,
      } as RenderOptions,
      prevEditor?.render,
      options?.reuseRestructIfExist !== false,
    );

    this.ketcherId = ketcherId;
    this._selection = null;
    this._tool = null;
    this.historyStack = [];
    this.historyPtr = 0;
    this.errorHandler = null;
    this.highlights = new Highlighter(this);
    this.renderAndRecoordinateStruct =
      this.renderAndRecoordinateStruct.bind(this);
    this.setOptions = this.setOptions.bind(this);
    this.setServerSettings(serverSettings);
    this.lastCursorPosition = {
      x: 0,
      y: 0,
    };
    this.hoverIcon = new HoverIcon(this);
    this.hoverIcon.updatePosition();
    this.contextMenu = {};
    this.rotateController = new RotateController(this);
    this.lastEvent = null;

    this.event = {
      message: new Subscription(),
      tooltip: new Subscription(),
      elementEdit: new PipelineSubscription(),
      bondEdit: new PipelineSubscription(),
      zoomIn: new PipelineSubscription(),
      zoomOut: new PipelineSubscription(),
      zoomChanged: new PipelineSubscription(),
      rgroupEdit: new PipelineSubscription(),
      sgroupEdit: new PipelineSubscription(),
      sdataEdit: new PipelineSubscription(),
      quickEdit: new PipelineSubscription(),
      attachEdit: new PipelineSubscription(),
      removeFG: new PipelineSubscription(),
      editMonomer: new PipelineSubscription(),
      change: new Subscription(),
      selectionChange: new PipelineSubscription(),
      aromatizeStruct: new PipelineSubscription(),
      dearomatizeStruct: new PipelineSubscription(),
      // TODO: correct
      enhancedStereoEdit: new PipelineSubscription(),
      confirm: new PipelineSubscription(),
      cursor: new PipelineSubscription(),
      showInfo: new PipelineSubscription(),
      apiSettings: new PipelineSubscription(),
      updateFloatingTools: new Subscription(),
      monomerWizardStateChange: new Subscription<boolean>(),
    };

    domEventSetup(this, clientArea);
    this.render.paper.canvas.dataset.testid = 'canvas';
  }

  isDitrty(): boolean {
    const position = this.historyPtr;
    const length = this.historyStack.length;
    return !length || !this.#origin
      ? false
      : !isEqual(this.historyStack[position - 1], this.#origin);
  }

  setOrigin(): void {
    const position = this.historyPtr;
    this.#origin = position ? this.historyStack[position - 1] : null;
  }

  tool(name?: string, opts?: unknown): Tool | null {
    if (arguments.length === 0) {
      return this._tool;
    }

    if (this._tool?.cancel) {
      this._tool.cancel();
    }

    const ToolConstructor: ToolConstructorInterface = toolsMap[name as string];

    const tool = new ToolConstructor(this, opts);

    const isAtomToolChosen = name === 'atom';
    if (!isAtomToolChosen) {
      this.hoverIcon.hide(true);
    }

    if (!tool || tool.isNotActiveTool) {
      return null;
    }

    const isSelectToolChosen =
      name === 'select' || name === 'fragmentSelection';
    if (!isSelectToolChosen) {
      this.rotateController.clean();
    }

    this._tool = tool;
    return this._tool;
  }

  clear(ignoreHistory = false) {
    this.struct(new Struct(), true, undefined, undefined, ignoreHistory);
  }

  renderAndRecoordinateStruct(
    struct: Struct,
    shouldCenterStruct = true,
    x?: number,
    y?: number,
    ignoreHistory = false,
  ): Struct {
    const action = fromNewCanvas(this.render.ctab, struct);

    this.update(action, ignoreHistory || this.isMonomerCreationWizardActive);

    if (shouldCenterStruct) {
      this.centerStruct();
    } else if (x != null && y != null) {
      this.positionStruct(x, y);
    }

    return this.render.ctab.molecule;
  }

  /**
  Apply {@link value}: {@link Struct} if provided to {@link render} and
  */
  struct(
    value?: Struct,
    shouldCenterStruct = true,
    x?: number,
    y?: number,
    ignoreHistory = false,
  ): Struct {
    if (arguments.length === 0) {
      return this.render.ctab.molecule;
    }

    KetcherLogger.log('Editor.struct(), start', value, shouldCenterStruct);

    this.selection(null);
    const struct = value ?? new Struct();

    const molecule = this.renderAndRecoordinateStruct(
      struct,
      shouldCenterStruct,
      x,
      y,
      ignoreHistory,
    );

    this.hoverIcon.create();
    KetcherLogger.log('Editor.struct(), end');
    return molecule;
  }

  // this is used by API addFragment method
  structToAddFragment(struct: Struct, x?: number, y?: number): Struct {
    if (x == null || y == null) {
      const superStruct = struct.mergeInto(this.render.ctab.molecule.clone());

      this.renderAndRecoordinateStruct(superStruct);
    } else {
      const position = new Vec2(x, y);
      const [action] = fromPaste(
        this.render.ctab,
        struct,
        position,
        0,
        false,
        true,
      );
      this.update(action, true);
    }

    this.centerViewportAccordingToStruct();

    return this.render.ctab.molecule;
  }

  setOptions(opts: string) {
    const options = JSON.parse(opts);
    this.event.apiSettings.dispatch({ ...options });
    const wasViewOnlyEnabled = !!this.render.options.viewOnlyMode;
    const result = this.render.updateOptions(opts);
    this.updateToolAfterOptionsChange(wasViewOnlyEnabled);
    return result;
  }

  /**
  Apply options from {@link value}
  */
  options(value?: Record<string, unknown>) {
    if (arguments.length === 0) {
      return this.render.options;
    }

    const struct = this.render.ctab.molecule;
    const zoom = this.render.options.zoom;
    this.render.clientArea.innerHTML = '';
    const wasViewOnlyEnabled = !!this.render.options.viewOnlyMode;

    // Keep the options the current render was built with (the user settings,
    // plus anything applied through setOptions) and put the new values on
    // top, otherwise every setting not passed here is lost with the old render.
    this.render = new Render(this.render.clientArea, {
      microModeScale: SCALE,
      ...this.render.userOptions,
      ...value,
    });
    this.updateToolAfterOptionsChange(wasViewOnlyEnabled);
    this.render.setMolecule(struct);

    const shouldPreservePosition = this.shouldPreserveStructPosition(
      value,
      struct,
    );

    this.struct(struct.clone(), !shouldPreservePosition);
    this.render.setZoom(zoom);
    this.render.update();
    return this.render.options;
  }

  public setServerSettings(serverSettings?: Record<string, unknown>) {
    this.serverSettings = serverSettings ?? {};
  }

  /**
  Determines whether structure position should be preserved when applying options.
  Preserves atom coordinates only when viewOnlyMode is being set/changed on existing structure.
  This prevents structures from shifting when enabling/disabling viewOnlyMode.
  In all other cases (opening files, changing settings), structures are centered as before.
  */
  private shouldPreserveStructPosition(
    options: Record<string, unknown> | undefined,
    struct: Struct,
  ): boolean {
    const hasAtoms = struct.atoms.size > 0;
    const isSettingViewOnlyMode = !!options && 'viewOnlyMode' in options;
    return hasAtoms && isSettingViewOnlyMode;
  }

  private updateToolAfterOptionsChange(wasViewOnlyEnabled: boolean) {
    const isViewOnlyEnabled = this.render.options.viewOnlyMode;
    if (
      (wasViewOnlyEnabled || isViewOnlyEnabled !== true) &&
      (!wasViewOnlyEnabled || isViewOnlyEnabled !== false)
    ) {
      return;
    }

    // We need to reset the tool to make sure it was recreated
    this.tool('select');
    this.event.change.dispatch('force');
    ketcherProvider.getKetcher(this.ketcherId).changeEvent.dispatch('force');
  }

  zoom(value?: number, event?: WheelEvent) {
    if (
      value === undefined ||
      arguments.length === 0 ||
      this.render.options.zoom === value
    ) {
      return this.render.options.zoom;
    }

    this.render.setZoom(value, event);

    this.render.update();
    this.rotateController.rerender();
    return this.render.options.zoom;
  }

  /**
  Moves the structure so that its center is in the center of the view.

  @param viewportElement optional element that covers the part of the
  canvas the structure should be centered in (e.g. the area left free by
  the monomer creation wizard's panels). The whole canvas is used if omitted.
  */
  centerStruct(viewportElement?: HTMLElement) {
    const structure = this.render.ctab;

    /*
     * While macromolecules mode is on, this canvas is hidden and its
     * ResizeObserver has collapsed the view box to 0x0. Entering the monomer
     * wizard straight from macro mode centers in the same tick the canvas is
     * shown again, before the observer fires, so re-measure here instead of
     * centering against an empty box (which lands the struct in the corner).
     */
    if (!this.render.viewBox.width || !this.render.viewBox.height) {
      this.render.resizeViewBox();
    }

    const structCenter = getStructCenter(structure);
    const viewBoxCenterInProto = Scale.canvasToModel(
      this.getViewportCenterInCanvas(viewportElement),
      this.render.options,
    );
    const shiftVector = viewBoxCenterInProto.sub(structCenter);
    if (this.monomerCreationState?.presetInitialValues) {
      this.rnaPresetWizardAutomaticShift =
        this.rnaPresetWizardAutomaticShift.add(shiftVector);
    }

    const structureToMove = getSelectionMap(structure);

    const action = fromMultipleMove(structure, structureToMove, shiftVector);
    this.update(action, true);
  }

  private getViewportCenterInCanvas(viewportElement?: HTMLElement): Vec2 {
    const { viewBox, options } = this.render;

    if (!viewportElement) {
      return new Vec2(
        viewBox.minX + viewBox.width / 2,
        viewBox.minY + viewBox.height / 2,
      );
    }

    const clientAreaRect = this.render.clientArea.getBoundingClientRect();
    const viewportRect = viewportElement.getBoundingClientRect();
    const viewportLeft = viewportRect.left - clientAreaRect.left;
    const viewportTop = viewportRect.top - clientAreaRect.top;

    return new Vec2(
      viewBox.minX + (viewportLeft + viewportRect.width / 2) / options.zoom,
      viewBox.minY + (viewportTop + viewportRect.height / 2) / options.zoom,
    );
  }

  /**
  Zooms and centers the structure loaded into the monomer creation wizard
  so that it fits the area left free by the wizard's panels.

  @param viewportElement the element that covers the available viewport
  */
  public fitStructToMonomerCreationViewport(viewportElement: HTMLElement) {
    if (this.render.ctab.molecule.atoms.size === 0) {
      return;
    }

    // Remember the view only once per wizard session, the wizard may fit
    // the structure several times (e.g. on resize)
    if (!this.viewBeforeMonomerCreationWizard) {
      this.viewBeforeMonomerCreationWizard = {
        zoom: this.render.options.zoom,
        viewBox: { ...this.render.viewBox },
      };
    }

    const viewportRect = viewportElement.getBoundingClientRect();
    const newZoom = this.getMonomerCreationWizardZoom({
      structBoundingBox: this.render.ctab.molecule.getCoordBoundingBox(),
      microModeScale: this.render.options.microModeScale,
      viewportWidth: viewportRect.width,
      viewportHeight: viewportRect.height,
      currentZoom: this.render.options.zoom,
    });

    if (newZoom !== this.render.options.zoom) {
      this.zoom(newZoom);
      this.event.zoomChanged.dispatch();
    }

    this.centerStruct(viewportElement);
  }

  public centerViewportAccordingToStruct(struct: Struct = this.struct()) {
    const isFitMinZoom = this.zoomAccordingContent(struct);

    const structBbox = struct.getCoordBoundingBox();
    const newScrollCoordinates = Coordinates.modelToCanvas(
      isFitMinZoom
        ? new Vec2(
            structBbox.min.x + (structBbox.max.x - structBbox.min.x) / 2,
            structBbox.min.y + (structBbox.max.y - structBbox.min.y) / 2,
          )
        : new Vec2(structBbox.min.x, structBbox.min.y),
    ).sub(
      new Vec2(this.render.viewBox.width / 2, this.render.viewBox.height / 2),
    );

    this.render.setViewBox((viewBox) => {
      return {
        ...viewBox,
        minX: newScrollCoordinates.x,
        minY: newScrollCoordinates.y,
      };
    });
  }

  positionStruct(x: number, y: number) {
    const struct = this.struct();
    const reStruct = this.render.ctab;
    const structBbox = struct.getCoordBoundingBox();
    const shiftVector = new Vec2(x, y).sub(structBbox.min);
    const structureToMove = getSelectionMap(reStruct);
    const action = fromMultipleMove(reStruct, structureToMove, shiftVector);
    this.update(action, true);
    this.centerViewportAccordingToStruct();
  }

  zoomAccordingContent(struct: Struct) {
    const MIN_ZOOM_VALUE = 0.1;
    const MAX_ZOOM_VALUE = 1;
    const MARGIN_IN_PIXELS = 60;
    const parsedStructCoordBoundingBox = struct.getCoordBoundingBox();
    const parsedStructSize = new Vec2(
      parsedStructCoordBoundingBox.max.x - parsedStructCoordBoundingBox.min.x,
      parsedStructCoordBoundingBox.max.y - parsedStructCoordBoundingBox.min.y,
    );
    const parsedStructSizeInPixels = {
      width:
        parsedStructSize.x *
        this.render.options.microModeScale *
        this.render.options.zoom,
      height:
        parsedStructSize.y *
        this.render.options.microModeScale *
        this.render.options.zoom,
    };
    const clientAreaBoundingBox =
      this.render.clientArea.getBoundingClientRect();

    if (
      parsedStructSizeInPixels.width + MARGIN_IN_PIXELS <
        clientAreaBoundingBox.width &&
      parsedStructSizeInPixels.height + MARGIN_IN_PIXELS <
        clientAreaBoundingBox.height
    ) {
      return true;
    }

    let newZoomValue =
      this.render.options.zoom /
      (parsedStructSizeInPixels.height - clientAreaBoundingBox.height >
      parsedStructSizeInPixels.width - clientAreaBoundingBox.width
        ? parsedStructSizeInPixels.height / clientAreaBoundingBox.height
        : parsedStructSizeInPixels.width / clientAreaBoundingBox.width);

    if (newZoomValue >= MAX_ZOOM_VALUE) {
      this.zoom(MAX_ZOOM_VALUE);
      return true;
    }

    newZoomValue -= MARGIN_IN_PIXELS / clientAreaBoundingBox.width;

    this.zoom(
      newZoomValue < MIN_ZOOM_VALUE
        ? MIN_ZOOM_VALUE
        : Number(newZoomValue.toFixed(2)),
    );
    this.event.zoomChanged.dispatch();

    return newZoomValue > MIN_ZOOM_VALUE;
  }

  public get monomerCreationState() {
    return this.render.monomerCreationState;
  }

  private set monomerCreationState(state: MonomerCreationState) {
    this.render.monomerCreationState = state;
    this.event.monomerWizardStateChange.dispatch(Boolean(state));
  }

  public setMonomerCreationSelectedType(
    type: KetMonomerClass | 'rnaPreset' | undefined,
  ) {
    const currentState = this.render.monomerCreationState;
    if (!currentState) return;
    this.render.monomerCreationState = {
      ...currentState,
      selectedMonomerClass: type,
    };
    this.render.update(true);
  }

  public markAsRnaComponent(
    componentKey: RnaPresetComponentKey,
    atomIds: number[],
    bondIds: number[],
  ) {
    const state = this.monomerCreationState;
    if (!state) return;

    state.rnaComponentAtoms ??= new Map();
    if (
      state.rnaComponentAttachmentPoints &&
      !state.rnaComponentAttachmentPoints.has(componentKey)
    ) {
      state.rnaComponentAttachmentPoints.set(componentKey, new Map());
      state.rnaComponentProblematicAttachmentPoints?.set(
        componentKey,
        new Set(),
      );
    }

    const prevComponentData = state.rnaComponentAtoms.get(componentKey);
    const prevAtomIds = prevComponentData?.atoms ?? [];
    const prevBondIds = prevComponentData?.bonds ?? [];

    const action = new Action([
      new MarkAsRnaComponentOperation(
        state,
        componentKey,
        atomIds,
        bondIds,
        prevAtomIds,
        prevBondIds,
      ),
    ]).perform(this.render.ctab);

    this.update(action);
  }

  public setConnectionAttachmentPoints(
    points: Map<AttachmentPointName, [number, number]>,
  ) {
    const currentState = this.render.monomerCreationState;
    if (!currentState) return;

    this.render.monomerCreationState = {
      ...currentState,
      ...(currentState.rnaComponentAttachmentPoints
        ? { visibleConnectionAttachmentPoints: points }
        : { connectionAttachmentPoints: points }),
    };
    this.render.update(true);
  }

  public setRnaComponentAttachmentPoints(
    componentKey?: RnaPresetComponentKey,
    componentConnections?: RnaComponentAttachmentPoints,
  ) {
    const state = this.monomerCreationState;
    if (!state?.rnaComponentAttachmentPoints) return;
    const points =
      componentKey && state.rnaComponentAttachmentPoints.get(componentKey);
    if (points === state.assignedAttachmentPoints && !componentConnections)
      return;
    const connections =
      componentConnections ?? state.rnaComponentConnectionAttachmentPoints;
    this.render.monomerCreationState = {
      ...state,
      assignedAttachmentPoints: points || new Map(),
      rnaComponentConnectionAttachmentPoints: connections,
      connectionAttachmentPoints:
        (componentKey && connections?.get(componentKey)) || new Map(),
      problematicAttachmentPoints:
        (componentKey &&
          state.rnaComponentProblematicAttachmentPoints?.get(componentKey)) ||
        new Set(),
      selectedMonomerClass: componentKey
        ? (state.presetInitialValues?.initialValues[componentKey]?.monomerItem
            .props.MonomerClass ??
          {
            sugar: KetMonomerClass.Sugar,
            base: KetMonomerClass.Base,
            phosphate: KetMonomerClass.Phosphate,
          }[componentKey])
        : 'rnaPreset',
    };
    this.render.update(true);
  }

  public setRnaComponentAttachmentPointsForAtom(atomId: number) {
    const componentKey = this.getRnaComponentForAtom(atomId);
    if (componentKey) this.setRnaComponentAttachmentPoints(componentKey);
  }

  /**
  Restricts which assigned attachment points are rendered on the canvas.
  Pass undefined to show all assigned attachment points (e.g. on Preset tab).
  */
  public setVisibleAssignedAttachmentPoints(
    points: Map<AttachmentPointName, [number, number]> | undefined,
  ) {
    const currentState = this.render.monomerCreationState;
    if (!currentState) return;

    this.render.monomerCreationState = {
      ...currentState,
      visibleAssignedAttachmentPoints: points,
    };
    this.render.update(true);
  }

  public highlightConnectionAttachmentPoint(name: AttachmentPointName | null) {
    if (!name) {
      this.render.ctab.setSelection(null);
      return;
    }

    const currentState = this.render.monomerCreationState;
    if (!currentState?.connectionAttachmentPoints) return;

    const atomPair = currentState.connectionAttachmentPoints.get(name);
    if (!atomPair) return;

    this.render.ctab.setSelection({ atoms: [atomPair[0]] });
  }

  /**
  Highlights a specific atom by its ID on the canvas (for use when the
  AP name alone is ambiguous, e.g. two components sharing the same AP name).
  Pass null to clear the highlight.
  */
  public highlightAtomById(atomId: number | null) {
    if (atomId === null) {
      this.render.ctab.setSelection(null);
      return;
    }
    this.render.ctab.setSelection({ atoms: [atomId] });
  }

  public get isMonomerCreationWizardActive() {
    return Boolean(this.monomerCreationState);
  }

  // Pairs of [atomId, attachmentPointLabel (as R1, R10 or similar)]
  private terminalRGroupAtoms: Array<[number, string]> = [];
  private potentialLeavingAtomsForAutoAssignment: number[] = [];
  private potentialLeavingAtomsForManualAssignment: number[] = [];
  private static readonly suitableAttachmentPointStereoTypes = new Set([
    Bond.PATTERN.STEREO.NONE,
    Bond.PATTERN.STEREO.UP,
    Bond.PATTERN.STEREO.DOWN,
  ]);

  private static isBondSuitableForAttachmentPoint(bond: Bond) {
    return bond.type === Bond.PATTERN.TYPE.SINGLE
      ? this.suitableAttachmentPointStereoTypes.has(bond.stereo)
      : false;
  }

  /**
  Derives the "attachment atom -> candidate leaving atoms" map straight from a
  struct: every terminal atom held by a bond that can carry an attachment
  point is a leaving group candidate for its only neighbour.

  `isMonomerCreationWizardEnabled` builds the same information from the
  canvas selection, but it never runs when an existing monomer is opened for
  editing, so that path needs this instead.
  */
  private static collectPotentialAttachmentPoints(
    struct: Struct,
    excludedLeavingAtomIds: Set<number> = new Set(),
  ) {
    const bondsPerAtom = new Map<number, number>();
    struct.bonds.forEach((bond) => {
      bondsPerAtom.set(bond.begin, (bondsPerAtom.get(bond.begin) ?? 0) + 1);
      bondsPerAtom.set(bond.end, (bondsPerAtom.get(bond.end) ?? 0) + 1);
    });

    const potentialAttachmentPoints = new Map<number, Set<number>>();
    struct.bonds.forEach((bond) => {
      if (!this.isBondSuitableForAttachmentPoint(bond)) {
        return;
      }

      (
        [
          [bond.begin, bond.end],
          [bond.end, bond.begin],
        ] as const
      ).forEach(([attachmentAtomId, leavingAtomId]) => {
        if (
          bondsPerAtom.get(leavingAtomId) !== 1 ||
          excludedLeavingAtomIds.has(leavingAtomId)
        ) {
          return;
        }

        const leavingAtomIds = potentialAttachmentPoints.get(attachmentAtomId);
        if (leavingAtomIds) {
          leavingAtomIds.add(leavingAtomId);
        } else {
          potentialAttachmentPoints.set(
            attachmentAtomId,
            new Set([leavingAtomId]),
          );
        }
      });
    });

    return potentialAttachmentPoints;
  }

  private static isValidTerminalRGroupAtom(
    atom: Atom | undefined,
    struct: Struct,
  ): boolean {
    // Caller must ensure: atom !== null, atom.rglabel !== null, atom.neighbors.length === 1
    if (!atom) {
      return false;
    }

    const bondToTerminalRGroupAtom = this.getBondByNeighborHalfBondId(
      struct,
      atom.neighbors[0],
    );

    return (
      bondToTerminalRGroupAtom !== null &&
      this.isBondSuitableForAttachmentPoint(bondToTerminalRGroupAtom)
    );
  }

  private static getBondByNeighborHalfBondId(
    struct: Struct,
    neighborHalfBondId?: number,
  ): Bond | null {
    if (!isNumber(neighborHalfBondId)) {
      return null;
    }

    const halfBond = struct.halfBonds.get(neighborHalfBondId);
    return halfBond ? (struct.bonds.get(halfBond.bid) ?? null) : null;
  }

  public get isMonomerCreationWizardEnabled() {
    // Reset stale state so openMonomerCreationWizard won't use outdated atom IDs
    this.terminalRGroupAtoms = [];
    this.potentialLeavingAtomsForAutoAssignment = [];
    this.potentialLeavingAtomsForManualAssignment = [];

    if (this.isMonomerCreationWizardActive) {
      return false;
    }

    if (!provideEditorInstance()) {
      return false;
    }

    const currentStruct = this.struct();
    const selection = this.selection();

    // When there's no selection, use all atoms from the structure
    const atomsToProcess =
      selection === null ? [...currentStruct.atoms.keys()] : selection.atoms;

    if (!atomsToProcess || atomsToProcess.length === 0) {
      return false;
    }

    const atomsToProcessSet = new Set(atomsToProcess);

    const selectionInvalid = atomsToProcess.some((atomId) => {
      const atom = currentStruct.atoms.get(atomId);

      if (!atom) {
        return true;
      }

      const { sgs, attachmentPoints, rglabel, neighbors, label } = atom;

      // Other S-groups load into the wizard as plain chemistry, but only
      // whole ones: saving removes an S-group from every atom it held
      const isInUnsupportedSGroup = [...sgs].some((sgroupId) => {
        const sgroup = currentStruct.sgroups.get(sgroupId);
        return (
          !sgroup ||
          sgroup.isMonomer ||
          sgroup.atoms.some(
            (sgroupAtomId) => !atomsToProcessSet.has(sgroupAtomId),
          )
        );
      });
      const isAttachmentPoint = attachmentPoints !== null;
      const isNonTerminalRGroupLabel = rglabel !== null && neighbors.length > 1;
      const isTerminalRGroupCandidate =
        rglabel !== null && neighbors.length === 1;
      const hasUnsupportedTerminalRGroupBond =
        isTerminalRGroupCandidate &&
        !Editor.isValidTerminalRGroupAtom(atom, currentStruct);
      const hasMultipleRGroupLabel =
        rglabel !== null && !isSingleRGroupAttachmentPoint(Number(rglabel));
      const belongsToRGroup = currentStruct.rgroups.some((rgroup) =>
        rgroup.frags.has(atom.fragment),
      );
      const isExtendedTableAtom = genericsList.includes(label);

      return (
        isInUnsupportedSGroup ||
        isAttachmentPoint ||
        isNonTerminalRGroupLabel ||
        hasUnsupportedTerminalRGroupBond ||
        hasMultipleRGroupLabel ||
        belongsToRGroup ||
        isExtendedTableAtom
      );
    });

    if (selectionInvalid) {
      return false;
    }

    const terminalRGroupAtoms = atomsToProcess.filter((atomId) => {
      const atom = currentStruct.atoms.get(atomId);

      // Bond suitability is already enforced in selectionInvalid for terminal R-group candidates.
      return atom?.rglabel !== null && atom?.neighbors.length === 1;
    });

    const bondsToOutside = currentStruct.bonds.filter((_, bond) => {
      return (
        (atomsToProcessSet.has(bond.begin) &&
          !atomsToProcessSet.has(bond.end)) ||
        (atomsToProcessSet.has(bond.end) && !atomsToProcessSet.has(bond.begin))
      );
    });

    const selectionHasInvalidOutgoingBonds = bondsToOutside.some(
      (bond) => !Editor.isBondSuitableForAttachmentPoint(bond),
    );
    if (selectionHasInvalidOutgoingBonds) {
      return false;
    }

    const potentialLeavingAtomsForAutoAssignment: number[] = [];
    bondsToOutside.forEach((bond) => {
      potentialLeavingAtomsForAutoAssignment.push(
        atomsToProcessSet.has(bond.begin) ? bond.end : bond.begin,
      );
    });

    const potentialLeavingAtomForManualAssignment: number[] = [];
    atomsToProcessSet.forEach((selectionAtomId) => {
      const selectionAtom = currentStruct.atoms.get(selectionAtomId);

      assert(selectionAtom);

      if (
        selectionAtom.neighbors.length > 1 ||
        isNumber(selectionAtom.rglabel)
      ) {
        return;
      }

      const bondToSelectionAtom = Editor.getBondByNeighborHalfBondId(
        currentStruct,
        selectionAtom.neighbors[0],
      );

      if (!bondToSelectionAtom) {
        return;
      }

      if (!Editor.isBondSuitableForAttachmentPoint(bondToSelectionAtom)) {
        return;
      }

      potentialLeavingAtomForManualAssignment.push(selectionAtomId);
    });

    const totalNumberOfAtomsForAutoAssignment =
      terminalRGroupAtoms.length +
      potentialLeavingAtomsForAutoAssignment.length;
    if (totalNumberOfAtomsForAutoAssignment > 8) {
      return false;
    }

    this.terminalRGroupAtoms = terminalRGroupAtoms.map((atomId) => {
      const atom = currentStruct.atoms.get(atomId);

      assert(atom);
      assert(atom.rglabel);

      const attachmentPointLabel = getAttachmentPointLabelWithBinaryShift(
        Number(atom.rglabel),
      );
      return [atomId, attachmentPointLabel];
    });
    this.potentialLeavingAtomsForAutoAssignment =
      potentialLeavingAtomsForAutoAssignment;
    this.potentialLeavingAtomsForManualAssignment =
      potentialLeavingAtomForManualAssignment;

    globalThis.dispatchEvent(new CustomEvent('monomerCreationEnabled'));

    return true;
  }

  public static isMinimalViableStructure(
    structure: Struct,
    monomerCreationState: MonomerCreationState,
  ) {
    const nonLeavingAtoms = structure.atoms.filter((atomId) => {
      assert(monomerCreationState);

      return [...monomerCreationState.assignedAttachmentPoints.values()].every(
        (atomPair) => atomPair[1] !== atomId,
      );
    });

    if (nonLeavingAtoms.size < 2) {
      return false;
    }

    const nonLeavingAtomBonds = structure.bonds.filter(
      (_, bond) =>
        nonLeavingAtoms.has(bond.begin) && nonLeavingAtoms.has(bond.end),
    );

    if (nonLeavingAtomBonds.size === 0) {
      return false;
    }

    const suitableBonds = nonLeavingAtomBonds.filter((_, bond) =>
      this.isBondSuitableForAttachmentPoint(bond),
    );

    return suitableBonds.size > 0;
  }

  static isStructureImpure(struct: Struct) {
    const { atoms, sgroups, rgroups, functionalGroups } = struct;

    return (
      sgroups.size > 0 ||
      rgroups.size > 0 ||
      functionalGroups.size > 0 ||
      [...atoms.values()].some((atom) => genericsList.includes(atom.label))
    );
  }

  private originalStruct: Struct = new Struct();
  private originalSelection: Selection = {};
  private originalHistoryStack: Action[] = [];
  private originalHistoryPointer = 0;
  // Zoom and view box of the canvas before the monomer creation wizard zoomed
  // into the structure, restored when the wizard is discarded
  private viewBeforeMonomerCreationWizard: {
    zoom: number;
    viewBox: ViewBox;
  } | null = null;
  private readonly selectedToOriginalAtomsIdMap = new Map<number, number>();

  private changeEventSubscriber: EditorSubscriber<ChangeEventData[]> | null =
    null;

  private onMonomerWizardFinish?: (
    hasSavedCanvas: boolean,
    completePreset?: () => void,
  ) => void | Promise<void>;

  private readonly monomerWizardMacroAtomIds = new Map<
    BaseMonomer['id'],
    ReadonlyMap<number, number>
  >();

  private pendingRnaPresetSave?: PreparedRnaPresetSave;
  private rnaPresetWizardAutomaticShift = new Vec2(0, 0);

  private completeMonomerWizardSession(hasSavedCanvas: boolean) {
    const onFinish = this.onMonomerWizardFinish;
    this.onMonomerWizardFinish = undefined;
    onFinish?.(hasSavedCanvas);
  }

  private finishMonomerWizardAfterMerge(merge: () => void) {
    setTimeout(() => {
      try {
        merge();
        this.completeMonomerWizardSession(true);
      } catch (error) {
        this.completeMonomerWizardSession(false);
        this.errorHandler?.(
          error instanceof Error ? error.message : String(error),
        );
      }
    }, 0);
  }

  openMonomerCreationWizardFromMacro(
    request: MonomerCreationWizardRequest | RnaPresetCreationWizardRequest,
    onFinish: (
      hasSavedCanvas: boolean,
      completePreset?: () => void,
    ) => void | Promise<void>,
  ) {
    const macroEditor = provideEditorInstance(this.ketcherId);
    if (!macroEditor)
      throw new Error('The RNA preset editor is no longer available.');
    const selectedEntities =
      macroEditor.drawingEntitiesManager.selectedEntities;
    const isLibraryRequest =
      request.mode === 'library' || request.mode === 'duplicate';
    const hasPresetTargets = 'kind' in request && request.targets.length > 0;
    const { struct, monomerToAtomIdMap } =
      macroEditor.beginMonomerWizardSession(
        !isLibraryRequest || hasPresetTargets,
      );
    this.monomerWizardMacroAtomIds.clear();
    monomerToAtomIdMap.forEach((atoms, monomer) =>
      this.monomerWizardMacroAtomIds.set(monomer.id, atoms),
    );
    this.onMonomerWizardFinish = (hasSavedCanvas, completePreset) => {
      const savedCanvas =
        hasSavedCanvas && (!isLibraryRequest || hasPresetTargets);
      return completePreset
        ? onFinish(savedCanvas, completePreset)
        : onFinish(savedCanvas);
    };
    try {
      if ('kind' in request) {
        this.selection(null);
        this.update(fromNewCanvas(this.render.ctab, struct), true);
        this.openRnaPresetCreationWizard(request);
        return;
      }
      if (request.mode === 'library' || request.mode === 'duplicate') {
        assert(request.libraryItem);
        this.openLibraryMonomerCreationWizard(
          request.libraryItem,
          request.mode,
        );
        return;
      }

      const atomIds = new Set<number>();
      if (request.mode === 'create') {
        selectedEntities.forEach(([, entity]) => {
          if (entity instanceof CoreAtom) {
            const atomId = monomerToAtomIdMap
              .get(entity.monomer)
              ?.get(entity.atomIdInMicroMode);
            if (isNumber(atomId)) atomIds.add(atomId);
          } else {
            monomerToAtomIdMap.get(entity as BaseMonomer)?.forEach((atomId) => {
              atomIds.add(atomId);
            });
          }
        });
        this.prepareMacroMonomersForCreation(
          struct,
          atomIds,
          monomerToAtomIdMap,
        );
      } else {
        assert(request.monomer);
        monomerToAtomIdMap.get(request.monomer)?.forEach((atomId) => {
          atomIds.add(atomId);
        });
      }
      if (atomIds.size === 0) {
        throw new Error('Select a structure to create or edit a monomer.');
      }
      const bonds = [...struct.bonds.entries()]
        .filter(([, bond]) => atomIds.has(bond.begin) && atomIds.has(bond.end))
        .map(([id]) => id);
      const selection = { atoms: [...atomIds], bonds };
      this.struct(struct, false);
      this.selection(selection);
      if (request.mode === 'create') {
        if (!this.isMonomerCreationWizardEnabled) {
          throw new Error(
            'The selected structure cannot be used to create a monomer.',
          );
        }
        this.openMonomerCreationWizard(selection);
      } else {
        assert(request.monomer);
        const findSGroupId = (monomer: BaseMonomer) => {
          const monomerAtomIds = monomerToAtomIdMap.get(monomer);
          if (!monomerAtomIds) {
            return undefined;
          }
          const monomerAtomIdsSet = new Set(monomerAtomIds.values());
          return [...struct.sgroups.entries()].find(
            ([, group]) =>
              group instanceof MonomerMicromolecule &&
              group.atoms.some((atomId) => monomerAtomIdsSet.has(atomId)),
          )?.[0];
        };

        // The edited monomer must come first — it defines the wizard's values.
        const primarySGroupId = findSGroupId(request.monomer);
        assert(isNumber(primarySGroupId));
        const sgroupIds = [primarySGroupId];

        if (request.mode === 'all') {
          selectedEntities.forEach(([, entity]) => {
            if (entity === request.monomer) {
              return;
            }
            const sgroupId = findSGroupId(entity as BaseMonomer);
            if (isNumber(sgroupId)) {
              sgroupIds.push(sgroupId);
            }
          });
        }

        this.openEditMonomerWizard(sgroupIds, request.mode === 'all');
      }
    } catch (error) {
      this.closeMonomerCreationWizard(true);
      this.completeMonomerWizardSession(false);
      throw error;
    }
  }

  private prepareMacroMonomersForCreation(
    struct: Struct,
    selectedAtoms: Set<number>,
    monomerToAtomIdMap: Map<BaseMonomer, Map<number, number>>,
  ) {
    const leavingAtoms = new Set<number>();
    const attachmentPlaceholders = new Map<number, number>();
    monomerToAtomIdMap.forEach((atomMap, monomer) => {
      if (![...atomMap.values()].every((id) => selectedAtoms.has(id))) {
        return;
      }
      monomer.monomerItem.attachmentPoints?.forEach((point, index) => {
        if (
          !monomer.isAttachmentPointUsed(monomer.listOfAttachmentPoints[index])
        ) {
          return;
        }

        const template = monomer.monomerItem.struct;
        const attachmentAtom = template.atoms.get(point.attachmentAtom);
        if (attachmentAtom?.label === 'R#') {
          // Legacy templates use a terminal R-group itself as the AP.
          const bonds = [...template.bonds.values()].filter(
            (bond) =>
              bond.begin === point.attachmentAtom ||
              bond.end === point.attachmentAtom,
          );
          if (bonds.length !== 1) {
            throw new Error(
              'Cannot expand a non-terminal attachment placeholder.',
            );
          }
          const neighborId =
            bonds[0].begin === point.attachmentAtom
              ? bonds[0].end
              : bonds[0].begin;
          const placeholderId = atomMap.get(point.attachmentAtom);
          const attachmentId = atomMap.get(neighborId);
          assert(isNumber(placeholderId) && isNumber(attachmentId));
          attachmentPlaceholders.set(placeholderId, attachmentId);
          leavingAtoms.add(placeholderId);
        }
        point.leavingGroup?.atoms.forEach((id) => {
          const atomId = atomMap.get(id);
          if (isNumber(atomId)) leavingAtoms.add(atomId);
        });
      });
    });
    [...struct.sgroups.entries()].forEach(([id, group]) => {
      if (
        !group.isMonomer ||
        !group.atoms.every((atomId) => selectedAtoms.has(atomId))
      ) {
        return;
      }

      struct.sGroupDelete(id);
      [...struct.functionalGroups.entries()].forEach(
        ([fgId, functionalGroup]) => {
          if (functionalGroup.relatedSGroupId === id) {
            struct.functionalGroups.delete(fgId);
          }
        },
      );
    });
    leavingAtoms.forEach((id) => {
      struct.atoms.delete(id);
      selectedAtoms.delete(id);
    });
    [...struct.bonds.entries()].forEach(([id, bond]) => {
      const begin = attachmentPlaceholders.get(bond.begin) ?? bond.begin;
      const end = attachmentPlaceholders.get(bond.end) ?? bond.end;
      if (begin === end || leavingAtoms.has(begin) || leavingAtoms.has(end)) {
        struct.bonds.delete(id);
      } else {
        bond.begin = begin;
        bond.end = end;
        if (selectedAtoms.has(bond.begin)) {
          bond.beginSuperatomAttachmentPointNumber = undefined;
        }
        if (selectedAtoms.has(bond.end)) {
          bond.endSuperatomAttachmentPointNumber = undefined;
        }
      }
    });
    struct.initHalfBonds();
    struct.initNeighbors();
  }

  /**
  Opens the wizard for monomer sgroups that are already present in the
  current struct. `sgroupIds[0]` is the monomer being edited; the rest only
  matter for "edit all instances", where they scope the update to the user's
  selection.

  Both entry points funnel through here: the "Edit Monomer" dialog in
  molecules mode, and the macromolecules context menu (which loads the
  converted struct into this editor first).
  */
  openEditMonomerWizard(sgroupIds: number[], shouldEditAllInstances = false) {
    const struct = this.struct();
    const primarySgroup = struct.sgroups.get(sgroupIds[0]);

    if (!(primarySgroup instanceof MonomerMicromolecule)) {
      return false;
    }

    const { monomer } = primarySgroup;
    const atoms = [...primarySgroup.atoms];
    const bonds = [...struct.bonds.entries()]
      .filter(
        ([, bond]) => atoms.includes(bond.begin) && atoms.includes(bond.end),
      )
      .map(([id]) => id);

    const initialValues = shouldEditAllInstances
      ? getEditAllInstancesInitialValues(
          monomer,
          provideEditorInstance()?.monomersLibraryParsedJson,
        )
      : getEditInstanceInitialValues(monomer);

    if (shouldEditAllInstances) {
      const selectedSGroupIds = sgroupIds.filter((id) => {
        const sgroup = struct.sgroups.get(id);
        return (
          sgroup instanceof MonomerMicromolecule &&
          isSameMonomerType(sgroup, monomer)
        );
      });

      if (selectedSGroupIds.length > 1) {
        initialValues.selectedSGroupIds = selectedSGroupIds;
      }
    }

    this.openMonomerCreationWizard(
      { atoms, bonds },
      {
        ...initialValues,
        /*
         * `monomer.position` is stale after a macro -> micro transition because
         * the struct is rescaled afterwards, while `pp` is kept in sync.
         */
        ...(primarySgroup.pp ? { position: new Vec2(primarySgroup.pp) } : {}),
      },
      primarySgroup.getAttachmentPoints(),
    );

    return true;
  }

  openLibraryMonomerCreationWizard(
    libraryItem: MonomerItemType,
    mode: 'library' | 'duplicate',
  ) {
    if (libraryItem.props.unresolved || libraryItem.struct.atoms.size === 0) {
      throw new Error('The selected monomer has no editable structure.');
    }
    const previousStruct = this.struct();
    const atomIdMap = new Map<number, number>();
    const structure = libraryItem.struct.clone(null, null, true, atomIdMap);
    const [Monomer] = monomerFactory(libraryItem);
    const monomer = new Monomer(libraryItem);
    const attachmentPoints =
      MacromoleculesConverter.convertMonomerAttachmentPointsToSGroupAttachmentPoints(
        monomer,
        atomIdMap,
      );
    const initialValues =
      mode === 'library'
        ? getLibraryEditInitialValues(
            libraryItem,
            provideEditorInstance()?.monomersLibraryParsedJson,
          )
        : { ...getEditInstanceInitialValues(libraryItem), libraryOnly: true };
    this.struct(structure, false);
    this.openMonomerCreationWizard(
      {
        atoms: [...structure.atoms.keys()],
        bonds: [...structure.bonds.keys()],
      },
      initialValues,
      attachmentPoints,
    );
    this.originalStruct = previousStruct;
    if (this.monomerCreationState) {
      this.monomerCreationState = {
        ...this.monomerCreationState,
        attachmentAtomIdsWithExternalBonds: undefined,
      };
    }
  }

  /**
  The wizard's uniqueness checks read the default monomers library, which
  loads lazily. The selection can change, another request can open the
  wizard, or the user can switch to macromolecules mode while it loads, so
  the wizard is checked again before it opens.
  */
  async openMonomerCreationWizardWhenLibraryLoaded() {
    await provideEditorInstance()?.ensureDefaultMonomersLibraryLoaded();

    if (
      !globalThis.isPolymerEditorTurnedOn &&
      this.isMonomerCreationWizardEnabled
    ) {
      this.openMonomerCreationWizard();
    }
  }

  openMonomerCreationWizard(
    selectionOverride?: Selection,
    editInstanceInitialValues?: MonomerCreationInitialValues,
    editInstanceAttachmentPoints?: ReadonlyArray<SGroupAttachmentPoint>,
    presetInitialValues?: RnaPresetCreationWizardRequest,
  ) {
    if (
      !provideEditorInstance(presetInitialValues ? this.ketcherId : undefined)
    ) {
      return;
    }

    const currentStruct = this.render.ctab.molecule;
    const rawSelection = selectionOverride ??
      this.selection() ?? {
        atoms: [...this.struct().atoms.keys()],
        bonds: [...this.struct().bonds.keys()],
      };
    const selection: Selection = {
      rxnArrows: [],
      rxnPluses: [],
      texts: [],
      rgroupAttachmentPoints: [],
      ...rawSelection,
    };

    this.originalSelection = selection;
    const preset = presetInitialValues
      ? prepareRnaPresetWizard(presetInitialValues)
      : undefined;
    const selectedStruct = preset?.struct ?? this.structSelected(selection);

    // Only the chemistry of S-groups enters the wizard, so abbreviations
    // show their atoms (#7637)
    selectedStruct.functionalGroups.clear();
    [...selectedStruct.sgroups.keys()].forEach((sgid) => {
      selectedStruct.sGroupDelete(sgid);
    });

    if (editInstanceInitialValues || preset) {
      this.terminalRGroupAtoms = [];
      this.potentialLeavingAtomsForAutoAssignment = [];
      this.potentialLeavingAtomsForManualAssignment = [];
    }

    // Each wizard session builds fresh mappings; stale entries from prior
    // sessions cause incorrect AP lookup in reconcileExternalBonds.
    this.selectedToOriginalAtomsIdMap.clear();

    /*
     * Upon cloning the structure each entity gets a new id thus losing the mapping between the new and original one
     * Original atom ids can be retrieved from the selection data (do not confuse with the selected struct) by index:
     * E.g. selection.atoms = [3, 5, 7] will correspond to selectedStruct.atoms = [0, 1, 2]
     * However, ids get sorted upon cloning so we have to sort the selection atoms first as well in order to retrieve the correct index
     */
    const originalToSelectedAtomsIdMap = new Map<number, number>();
    [...(selection.atoms ?? [])]
      .sort((a, b) => a - b)
      .forEach((atomId, i) => {
        originalToSelectedAtomsIdMap.set(atomId, i);
        this.selectedToOriginalAtomsIdMap.set(i, atomId);
      });

    const assignedAttachmentPoints = new Map<
      AttachmentPointName,
      [number, number]
    >();
    const attachmentAtomIdsWithExternalBonds = new Map<
      AttachmentPointName,
      [number, number]
    >();

    editInstanceAttachmentPoints?.forEach((attachmentPoint) => {
      if (!attachmentPoint.attachmentPointNumber) {
        return;
      }

      const attachmentAtomId = originalToSelectedAtomsIdMap.get(
        attachmentPoint.atomId,
      );
      const leavingAtomId = originalToSelectedAtomsIdMap.get(
        attachmentPoint.leaveAtomId as number,
      );

      if (!isNumber(attachmentAtomId) || !isNumber(leavingAtomId)) {
        return;
      }

      /*
       * Monomer templates keep an `rglabel` on every leaving group atom (see
       * `fillStructRgLabelsByMonomerTemplate`). Inside the wizard the monomer
       * sgroup is gone, so the renderer can no longer resolve that label back
       * to the real element and would draw the atom as "R1"/"R2" instead of
       * "O", "H", etc. The attachment point name is drawn separately anyway,
       * so drop the rglabel — exactly like the newly created leaving atoms of
       * the "create monomer" flow do.
       */
      const leavingAtom = selectedStruct.atoms.get(leavingAtomId);
      if (leavingAtom && leavingAtom.label !== 'R#') {
        leavingAtom.rglabel = null;
      }

      assignedAttachmentPoints.set(
        getAttachmentPointLabel(attachmentPoint.attachmentPointNumber),
        [attachmentAtomId, leavingAtomId],
      );
      attachmentAtomIdsWithExternalBonds.set(
        getAttachmentPointLabel(attachmentPoint.attachmentPointNumber),
        [attachmentAtomId, leavingAtomId],
      );
    });

    const sideTerminalSGroupAtoms = this.terminalRGroupAtoms.filter(
      ([, attachmentPointLabel]) =>
        attachmentPointLabel !== AttachmentPointName.R1 &&
        attachmentPointLabel !== AttachmentPointName.R2,
    );
    let sideAttachmentPointsNames: AttachmentPointName[] = [];
    for (let i = 0; i < sideTerminalSGroupAtoms.length; i++) {
      const attachmentPointNumber = i + 3;
      if (attachmentPointNumber > 8) {
        break;
      }

      sideAttachmentPointsNames = sideAttachmentPointsNames.concat(
        getAttachmentPointLabel(attachmentPointNumber),
      );
    }

    const terminalRGroupAtomsSortedByLabel = [...this.terminalRGroupAtoms].sort(
      ([, labelA], [, labelB]) => {
        const labelANumber = getAttachmentPointNumberFromLabel(
          labelA as AttachmentPointName,
        );
        const labelBNumber = getAttachmentPointNumberFromLabel(
          labelB as AttachmentPointName,
        );
        return labelANumber - labelBNumber;
      },
    );

    terminalRGroupAtomsSortedByLabel.forEach(
      ([atomId, attachmentPointLabel]) => {
        const selectedStructLeavingAtomId =
          originalToSelectedAtomsIdMap.get(atomId);

        assert(selectedStructLeavingAtomId !== undefined);

        const selectedStructLeavingAtom = selectedStruct.atoms.get(
          selectedStructLeavingAtomId,
        );

        assert(selectedStructLeavingAtom);
        assert(selectedStructLeavingAtom.rglabel);

        let attachmentPointName: AttachmentPointName;

        // Check if this is R1 or R2 and if it's already assigned
        const isR1OrR2 =
          attachmentPointLabel === AttachmentPointName.R1 ||
          attachmentPointLabel === AttachmentPointName.R2;
        const isAlreadyAssigned = assignedAttachmentPoints.has(
          attachmentPointLabel as AttachmentPointName,
        );

        if (
          (isR1OrR2 && !isAlreadyAssigned) ||
          (!isR1OrR2 &&
            sideAttachmentPointsNames.includes(
              attachmentPointLabel as AttachmentPointName,
            ))
        ) {
          attachmentPointName = attachmentPointLabel as AttachmentPointName;
        } else {
          // For duplicate R1/R2 or other cases, assign to smallest available Rn (n>2)
          // or fall back to R1/R2 if no side attachment points are available
          const assignedAttachmentPointNames = [
            ...assignedAttachmentPoints.keys(),
          ];
          // Skip R1/R2 when:
          // 1. Processing a duplicate R1/R2 label (requirement 2.6: prefer R3+)
          // 2. Processing other labels when we haven't assigned all expected side attachments yet
          const shouldSkipR1AndR2 =
            isR1OrR2 ||
            assignedAttachmentPointNames.length <
              sideAttachmentPointsNames.length;
          attachmentPointName = getNextFreeAttachmentPoint(
            assignedAttachmentPointNames,
            shouldSkipR1AndR2,
          );
        }

        selectedStructLeavingAtom.rglabel = null;
        selectedStructLeavingAtom.label = AtomLabel.H;

        const neighborHalfBondId = selectedStructLeavingAtom.neighbors[0];

        const selectedStructAttachmentAtomId =
          selectedStruct.halfBonds.get(neighborHalfBondId)?.end;

        assert(selectedStructAttachmentAtomId !== undefined);

        assignedAttachmentPoints.set(attachmentPointName, [
          selectedStructAttachmentAtomId,
          selectedStructLeavingAtomId,
        ]);
      },
    );

    this.potentialLeavingAtomsForAutoAssignment.forEach((leavingAtomId) => {
      const leavingAtom = currentStruct.atoms.get(leavingAtomId);
      assert(leavingAtom);

      let attachmentAtomId = -1;
      leavingAtom.neighbors.forEach((halfBondId) => {
        const halfBond = currentStruct.halfBonds.get(halfBondId);
        assert(halfBond !== undefined);

        if (selection.atoms?.includes(halfBond.end)) {
          attachmentAtomId = halfBond.end;
        }
      });

      if (attachmentAtomId === -1) {
        return;
      }

      const selectedStructLeavingAtom = new Atom({
        label: AtomLabel.H,
        pp: leavingAtom.pp,
      });
      const selectedStructLeavingAtomId = selectedStruct.atoms.add(
        selectedStructLeavingAtom,
      );
      this.selectedToOriginalAtomsIdMap.set(
        selectedStructLeavingAtomId,
        leavingAtomId,
      );

      const selectedStructAttachmentAtomId =
        originalToSelectedAtomsIdMap.get(attachmentAtomId);
      assert(selectedStructAttachmentAtomId !== undefined);

      this.selectedToOriginalAtomsIdMap.set(
        selectedStructAttachmentAtomId,
        attachmentAtomId,
      );

      const bondFromOriginalAttachmentAtom = [
        ...currentStruct.bonds.values(),
      ].find(
        (bond) =>
          (bond.begin === leavingAtomId && bond.end === attachmentAtomId) ||
          (bond.end === leavingAtomId && bond.begin === attachmentAtomId),
      );
      assert(bondFromOriginalAttachmentAtom);

      const newBond = new Bond({
        type: bondFromOriginalAttachmentAtom.type,
        stereo: bondFromOriginalAttachmentAtom.stereo,
        begin: selectedStructAttachmentAtomId,
        end: selectedStructLeavingAtomId,
      });
      selectedStruct.bonds.add(newBond);

      const assignedAttachmentPointNames = [...assignedAttachmentPoints.keys()];
      const attachmentPointName = getNextFreeAttachmentPoint(
        assignedAttachmentPointNames,
        assignedAttachmentPointNames.length < sideAttachmentPointsNames.length,
      );

      assignedAttachmentPoints.set(attachmentPointName, [
        selectedStructAttachmentAtomId,
        selectedStructLeavingAtomId,
      ]);
      attachmentAtomIdsWithExternalBonds.set(attachmentPointName, [
        selectedStructAttachmentAtomId,
        selectedStructLeavingAtomId,
      ]);
    });

    /*
     * Editing an existing monomer never goes through
     * `isMonomerCreationWizardEnabled`, so there is no precomputed selection
     * data to derive leaving group candidates from (the stale one is dropped
     * above). Read them off the wizard struct instead, otherwise no terminal
     * atom of an edited monomer could be marked as a leaving group.
     */
    const potentialAttachmentPoints =
      editInstanceInitialValues || preset
        ? Editor.collectPotentialAttachmentPoints(
            selectedStruct,
            new Set(
              Array.from(
                preset
                  ? [...preset.rnaComponentAttachmentPoints.values()].flatMap(
                      (points) => [...points.values()],
                    )
                  : assignedAttachmentPoints.values(),
                ([, leavingAtomId]) => leavingAtomId,
              ),
            ),
          )
        : new Map<number, Set<number>>();
    this.potentialLeavingAtomsForManualAssignment.forEach((leavingAtomId) => {
      const leavingAtom = currentStruct.atoms.get(leavingAtomId);
      assert(leavingAtom);

      const originalLeavingAtomId =
        originalToSelectedAtomsIdMap.get(leavingAtomId);
      const isLeavingAtomSelected = isNumber(originalLeavingAtomId);

      if (!isLeavingAtomSelected) {
        return;
      }

      let attachmentAtomId = -1;
      leavingAtom.neighbors.forEach((halfBondId) => {
        const halfBond = currentStruct.halfBonds.get(halfBondId);
        assert(halfBond !== undefined);

        if (selection.atoms?.includes(halfBond.end)) {
          attachmentAtomId = halfBond.end;
        }
      });

      if (attachmentAtomId === -1) {
        return;
      }

      const originalAttachmentAtomId =
        originalToSelectedAtomsIdMap.get(attachmentAtomId);

      if (!isNumber(originalAttachmentAtomId)) {
        return;
      }

      const potentialLeavingAtomsSet = potentialAttachmentPoints.get(
        originalAttachmentAtomId,
      );
      if (potentialLeavingAtomsSet) {
        potentialLeavingAtomsSet.add(originalLeavingAtomId);
      } else {
        const potentialLeavingAtoms = new Set([originalLeavingAtomId]);
        potentialAttachmentPoints.set(
          originalAttachmentAtomId,
          potentialLeavingAtoms,
        );
      }
    });

    const hasDefaultAttachmentPoints =
      this.terminalRGroupAtoms.length > 0 ||
      this.potentialLeavingAtomsForAutoAssignment.length > 0;

    this.monomerCreationState = {
      assignedAttachmentPoints,
      potentialAttachmentPoints,
      problematicAttachmentPoints: new Set(),
      hasDefaultAttachmentPoints,
      ...(editInstanceInitialValues ? { editInstanceInitialValues } : {}),
      ...(preset
        ? {
            presetInitialValues,
            rnaComponentAtoms: preset.rnaComponentAtoms,
            rnaComponentAttachmentPoints: preset.rnaComponentAttachmentPoints,
            rnaComponentSourceAtomIds: preset.rnaComponentSourceAtomIds,
            rnaComponentProblematicAttachmentPoints: new Map(
              [...preset.rnaComponentAttachmentPoints.keys()].map((key) => [
                key,
                new Set<AttachmentPointName>(),
              ]),
            ),
            rnaConnectionLeavingAtoms: preset.connectionLeavingAtoms,
            selectedMonomerClass: 'rnaPreset' as const,
            isRnaPresetMode: true,
          }
        : {}),
      ...(attachmentAtomIdsWithExternalBonds.size > 0
        ? {
            attachmentAtomIdsWithExternalBonds,
          }
        : {}),
    };

    this.originalHistoryStack = this.historyStack;
    this.originalHistoryPointer = this.historyPtr;
    this.originalStruct = currentStruct;

    if (preset) this.rnaPresetWizardAutomaticShift = new Vec2(0, 0);

    this.historyStack = [];
    this.historyPtr = 0;
    this.struct(selectedStruct);

    this.subscribeToChangeEventInMonomerCreationWizard();
  }

  openRnaPresetCreationWizard(request: RnaPresetCreationWizardRequest) {
    this.openMonomerCreationWizard(undefined, undefined, undefined, request);
  }

  assignLeavingGroupAtom(atomId: number) {
    this.setRnaComponentAttachmentPointsForAtom(atomId);
    const action = new Action([
      new AssignLeavingGroupAtomOperation(this.monomerCreationState, atomId),
    ]).perform(this.render.ctab);

    this.update(action);
  }

  assignConnectionPointAtom(
    atomId: number,
    attachmentPointName?: AttachmentPointName,
    assignedAttachmentPointsByMonomer?: Map<
      AttachmentPointName,
      [number, number]
    >,
    monomerStructure?: Selection,
    shouldForceAddNewLeavingGroupAtom = false,
    leavingAtomLabel: AtomLabel = AtomLabel.H,
    leavingAtomPosition?: Vec2,
  ) {
    assert(this.monomerCreationState);

    if (!assignedAttachmentPointsByMonomer)
      this.setRnaComponentAttachmentPointsForAtom(atomId);

    const potentialLeavingAtoms =
      this.monomerCreationState.potentialAttachmentPoints.get(atomId);

    let leavingAtomId: number;
    let additionalAction: Action | null = null;
    if (!shouldForceAddNewLeavingGroupAtom && potentialLeavingAtoms) {
      const [, minimalAtomicNumberAtomId] = [...potentialLeavingAtoms]
        .sort((a, b) => a - b)
        .reduce(
          (acc, currentAtomId) => {
            const atom = this.struct().atoms.get(currentAtomId);
            assert(atom);

            const atomicNumber = Elements.get(atom.label)?.number;
            if (atomicNumber !== undefined) {
              const minimalAtomicNumber = acc[0];
              if (atomicNumber < minimalAtomicNumber) {
                return [atomicNumber, currentAtomId];
              }
            }

            return acc;
          },
          [999, -1] as [number, number],
        );

      leavingAtomId = minimalAtomicNumberAtomId;
    } else {
      const [bondAdditionAction, , endAtomId, newBondId] = fromBondAddition(
        this.render.ctab,
        { type: Bond.PATTERN.TYPE.SINGLE, stereo: Bond.PATTERN.STEREO.NONE },
        atomId,
        { label: leavingAtomLabel },
        undefined,
        leavingAtomPosition,
      );

      additionalAction = bondAdditionAction;
      leavingAtomId = endAtomId;

      if (monomerStructure) {
        monomerStructure.atoms?.push(leavingAtomId);
        monomerStructure.bonds?.push(newBondId);
      }
    }

    let finalAction = new Action([
      new AssignAttachmentAtomOperation(
        this.monomerCreationState,
        atomId,
        leavingAtomId,
        attachmentPointName,
        assignedAttachmentPointsByMonomer,
      ),
    ]).perform(this.render.ctab);

    if (additionalAction) {
      finalAction = finalAction.mergeWith(additionalAction);
    }

    this.update(finalAction);
  }

  closeMonomerCreationWizard(
    shouldRestoreOriginalStruct = false,
    shouldNotifySession = true,
  ) {
    if (!this.isMonomerCreationWizardActive) {
      return;
    }

    this.unsubscribeFromChangeEventInMonomerCreationWizard();
    this.render.monomerCreationState = null;

    this.historyStack = this.originalHistoryStack;
    this.historyPtr = this.originalHistoryPointer;

    if (shouldRestoreOriginalStruct) {
      this.selection(null);
      this.update(fromNewCanvas(this.render.ctab, this.originalStruct), true);
      this.hoverIcon.create();
      this.restoreViewBeforeMonomerCreationWizard();
    }

    this.viewBeforeMonomerCreationWizard = null;
    this.monomerCreationState = null;
    this.monomerWizardMacroAtomIds.clear();

    this.tool('select');
    if (shouldNotifySession) {
      this.completeMonomerWizardSession(false);
    }
  }

  private restoreViewBeforeMonomerCreationWizard() {
    const savedView = this.viewBeforeMonomerCreationWizard;

    if (!savedView) {
      return;
    }

    this.zoom(savedView.zoom);
    this.render.setViewBox(savedView.viewBox);
    this.event.zoomChanged.dispatch();
  }

  saveNewMonomer(data: SaveNewMonomerData) {
    if (!this.monomerCreationState) {
      throw new Error(
        'Monomer creation wizard is not active, cannot save new monomer',
      );
    }
    const ketSerializer = new KetSerializer();
    const ketMicromolecule = JSON.parse(
      ketSerializer.serialize(data.structure),
    );

    const {
      symbol,
      name,
      type,
      naturalAnalogue,
      modificationTypes,
      aliasHELM,
      aliasBILN,
      hidden,
    } = data;
    const sourceMonomerItem = data.source?.monomerItem;
    const sourceTemplate = sourceMonomerItem
      ? provideEditorInstance(this.ketcherId)?.monomersLibraryParsedJson?.[
          getMonomerTemplateReferenceFromMonomerItem(sourceMonomerItem)
        ]
      : undefined;
    const originalTemplate =
      sourceTemplate?.type === KetTemplateType.MONOMER_TEMPLATE
        ? sourceTemplate
        : undefined;

    const attachmentPoints: IKetAttachmentPoint[] = [];
    const sortedAttachmentPointsData = new Map<string, [number, number]>(
      [...data.attachmentPoints].sort(([leftName], [rightName]) =>
        leftName.localeCompare(rightName),
      ),
    );

    sortedAttachmentPointsData.forEach(
      ([attachmentAtomId, leavingAtomId], attachmentPointName) => {
        let attachmentPointType: 'left' | 'right' | 'side' = 'side';
        if (attachmentPointName === AttachmentPointName.R1) {
          attachmentPointType = 'left';
        } else if (attachmentPointName === AttachmentPointName.R2) {
          attachmentPointType = 'right';
        }

        const sourcePoint = sourceMonomerItem?.attachmentPoints?.find(
          (point) => {
            const sourceAttachment = data.source?.atomIdMap.get(
              point.attachmentAtom,
            );
            if (point.leavingGroup.atoms.length) {
              return (
                sourceAttachment === attachmentAtomId &&
                data.source?.atomIdMap.get(point.leavingGroup.atoms[0]) ===
                  leavingAtomId
              );
            }
            if (
              sourceAttachment !== leavingAtomId ||
              sourceMonomerItem.struct.atoms.get(point.attachmentAtom)
                ?.label !== 'R#' ||
              data.structure.atoms.get(leavingAtomId)?.label !== 'R#'
            )
              return false;
            const bonds = [...sourceMonomerItem.struct.bonds.values()].filter(
              (bond) =>
                bond.begin === point.attachmentAtom ||
                bond.end === point.attachmentAtom,
            );
            const bond = bonds[0];
            return (
              bonds.length === 1 &&
              bond.type === Bond.PATTERN.TYPE.SINGLE &&
              data.source?.atomIdMap.get(
                bond.begin === point.attachmentAtom ? bond.end : bond.begin,
              ) === attachmentAtomId
            );
          },
        );
        const originalLeavingAtoms = sourcePoint?.leavingGroup.atoms.map((id) =>
          data.source?.atomIdMap.get(id),
        );
        const hasOriginalLeavingGroup = originalLeavingAtoms?.every(
          (id): id is number =>
            id !== undefined && data.structure.atoms.has(id),
        );

        const attachmentPoint: IKetAttachmentPoint = {
          ...sourcePoint,
          attachmentAtom:
            sourcePoint?.leavingGroup.atoms.length === 0
              ? leavingAtomId
              : attachmentAtomId,
          leavingGroup: {
            ...sourcePoint?.leavingGroup,
            atoms: hasOriginalLeavingGroup
              ? originalLeavingAtoms
              : [leavingAtomId],
          },
          type: attachmentPointType,
          ...(sourceMonomerItem ? { label: attachmentPointName } : {}),
        };
        attachmentPoints.push(attachmentPoint);
      },
    );

    const monomerId = `${symbol}___${name}${hidden ? '___hidden' : ''}`;
    const monomerRef = setMonomerTemplatePrefix(monomerId);
    const monomerHELMClass = getHELMClassByKetMonomerClass(type);
    const naturalAnalogueToUse = fillNaturalAnalogueForPhosphateAndSugar(
      naturalAnalogue,
      type,
    );

    const monomerTemplate: IKetMonomerTemplate = {
      ...originalTemplate,
      ...(sourceMonomerItem
        ? {
            name: sourceMonomerItem.props.MonomerName,
            naturalAnalog:
              sourceMonomerItem.props.MonomerNaturalAnalogThreeLettersCode,
            idtAliases: sourceMonomerItem.props.idtAliases,
            aliasAxoLabs: sourceMonomerItem.props.aliasAxoLabs,
            hidden: sourceMonomerItem.props.hidden,
          }
        : {}),
      type: KetTemplateType.MONOMER_TEMPLATE,
      id: monomerId,
      class: type,
      classHELM:
        sourceMonomerItem?.props.MonomerClass === type
          ? sourceMonomerItem.props.MonomerType
          : monomerHELMClass,
      alias: symbol,
      fullName:
        sourceMonomerItem &&
        name ===
          (sourceMonomerItem.props.MonomerFullName ??
            sourceMonomerItem.props.Name)
          ? sourceMonomerItem.props.MonomerFullName
          : name,
      naturalAnalogShort: sourceMonomerItem
        ? naturalAnalogue
        : naturalAnalogueToUse,
      modificationTypes:
        modificationTypes ?? sourceMonomerItem?.props.modificationTypes,
      aliasHELM,
      aliasBILN,
      // TODO: Even though atoms positions are normalized, collapsing/expanding monomers still has some shift, investigate
      atoms: normalizeMonomerAtomsPositions(ketMicromolecule.mol0.atoms),
      bonds: ketMicromolecule.mol0.bonds,
      attachmentPoints,
      ...(!sourceMonomerItem && hidden ? { hidden: true } : {}),
      root: {
        nodes: [],
        connections: [],
        templates: [
          {
            $ref: monomerRef,
          },
        ],
      },
    };

    let monomerItem =
      ketSerializer.convertMonomerTemplateToLibraryItem(monomerTemplate);
    if (
      [...data.structure.atoms.values()].some((atom) => atom.label === 'R#')
    ) {
      data.structure.atoms.forEach((atom, id) => {
        if (atom.label !== 'R#') return;
        const templateAtom = monomerItem.struct.atoms.get(id);
        assert(templateAtom);
        const copy = atom.clone();
        copy.pp = templateAtom.pp;
        copy.rglabel = [...data.attachmentPoints.values()].some(
          ([, leavingAtomId]) => leavingAtomId === id,
        )
          ? templateAtom.rglabel
          : null;
        monomerItem.struct.atoms.set(id, copy);
      });
      const [Component] = monomerFactory(monomerItem);
      const component = new Component(monomerItem);
      const ketMonomer = JSON.parse(
        ketSerializer.serializeMicromolecules(monomerItem.struct, component),
      ).mol0;
      monomerTemplate.atoms = normalizeMonomerAtomsPositions(ketMonomer.atoms);
      monomerTemplate.bonds = ketMonomer.bonds;
      monomerItem =
        ketSerializer.convertMonomerTemplateToLibraryItem(monomerTemplate);
    }
    if (sourceMonomerItem) {
      monomerItem.props = {
        ...sourceMonomerItem.props,
        ...monomerItem.props,
        ...(sourceMonomerItem.props.MonomerCode !== undefined
          ? { MonomerCode: symbol }
          : {}),
      };
    }
    const [Monomer] = monomerFactory(monomerItem);
    const monomerBBox = data.structure.getCoordBoundingBoxObj();
    const monomerPosition = new Vec2(
      (monomerBBox.min.x + monomerBBox.max.x) / 2,
      (monomerBBox.min.y + monomerBBox.max.y) / 2,
    );
    const monomer = new Monomer(monomerItem, monomerPosition);

    return {
      monomer,
      monomerTemplate,
      monomerRef,
    };
  }

  private getAtomsCenter(struct: Struct, atomIds: number[]): Vec2 | null {
    let x = 0;
    let y = 0;
    let count = 0;

    atomIds.forEach((atomId) => {
      const atom = struct.atoms.get(atomId);
      if (!atom?.pp) {
        return;
      }

      x += atom.pp.x;
      y += atom.pp.y;
      count += 1;
    });

    return count > 0 ? new Vec2(x / count, y / count) : null;
  }

  private getAttachmentPointForBondEndpoint(
    attachmentPoints: ReadonlyArray<SGroupAttachmentPoint>,
    atomId: number,
    attachmentPointNumber?: number,
  ): SGroupAttachmentPoint | undefined {
    const attachmentPointByNumber = isNumber(attachmentPointNumber)
      ? attachmentPoints.find(
          (attachmentPoint) =>
            attachmentPoint.attachmentPointNumber === attachmentPointNumber,
        )
      : undefined;

    return (
      attachmentPointByNumber ??
      attachmentPoints.find(
        (attachmentPoint) => attachmentPoint.atomId === atomId,
      )
    );
  }

  private updateBondEndpointByAttachmentPoint(
    bond: Bond,
    endpoint: 'begin' | 'end',
    sgroup: SGroup,
  ): boolean {
    const atomId = endpoint === 'begin' ? bond.begin : bond.end;
    const attachmentPointNumber =
      endpoint === 'begin'
        ? bond.beginSuperatomAttachmentPointNumber
        : bond.endSuperatomAttachmentPointNumber;
    const attachmentPoint = this.getAttachmentPointForBondEndpoint(
      sgroup.getAttachmentPoints(),
      atomId,
      attachmentPointNumber,
    );

    if (!attachmentPoint) {
      return false;
    }

    if (endpoint === 'begin') {
      bond.begin = attachmentPoint.atomId;
      bond.beginSuperatomAttachmentPointNumber =
        attachmentPoint.attachmentPointNumber;
    } else {
      bond.end = attachmentPoint.atomId;
      bond.endSuperatomAttachmentPointNumber =
        attachmentPoint.attachmentPointNumber;
    }

    return true;
  }

  private getMonomerExternalBonds(
    struct: Struct,
    sgroup: SGroup,
  ): MonomerExternalBond[] {
    const atomIds = new Set<number>(SGroup.getAtoms(struct, sgroup));
    const attachmentPoints = sgroup.getAttachmentPoints();
    const getAttachmentPointNumber = (
      atomId: number,
      bondAttachmentPointNumber?: number,
    ) =>
      this.getAttachmentPointForBondEndpoint(
        attachmentPoints,
        atomId,
        bondAttachmentPointNumber,
      )?.attachmentPointNumber ?? bondAttachmentPointNumber;
    const externalBonds: MonomerExternalBond[] = [];

    struct.bonds.forEach((bond) => {
      const isBeginInMonomer = atomIds.has(bond.begin);
      const isEndInMonomer = atomIds.has(bond.end);

      if (isBeginInMonomer === isEndInMonomer) {
        return;
      }

      externalBonds.push({
        bond: bond.clone(),
        targetEndpoint: isBeginInMonomer ? 'begin' : 'end',
        attachmentPointNumber: isBeginInMonomer
          ? getAttachmentPointNumber(
              bond.begin,
              bond.beginSuperatomAttachmentPointNumber,
            )
          : getAttachmentPointNumber(
              bond.end,
              bond.endSuperatomAttachmentPointNumber,
            ),
      });
    });

    return externalBonds;
  }

  private deleteMonomerStructure(struct: Struct, sgroup: SGroup) {
    const atomIds = new Set<number>(SGroup.getAtoms(struct, sgroup));
    const bondIdsToDelete: number[] = [];

    struct.bonds.forEach((bond, bondId) => {
      if (atomIds.has(bond.begin) || atomIds.has(bond.end)) {
        bondIdsToDelete.push(bondId);
      }
    });

    bondIdsToDelete.forEach((bondId) => struct.bonds.delete(bondId));

    if (struct.sgroups.get(sgroup.id)) {
      struct.sGroupDelete(sgroup.id);
    }

    atomIds.forEach((atomId) => struct.atoms.delete(atomId));
  }

  private setMonomerExpandedState(sgroup: SGroup, isExpanded: boolean) {
    sgroup.data.expanded = isExpanded;

    const monomer = (sgroup as EditableSGroupMonomer).monomer;
    if (monomer?.monomerItem) {
      monomer.monomerItem.expanded = isExpanded;
    }
  }

  private cloneMonomer(newMonomer: BaseMonomer): BaseMonomer {
    const [Monomer] = monomerFactory(newMonomer.monomerItem);

    return new Monomer(newMonomer.monomerItem, new Vec2(newMonomer.position));
  }

  private getOriginalSelectedMonomerExpanded(
    selectedOriginalAtoms: Set<number>,
  ): boolean {
    let isExpanded = true;

    this.originalStruct.sgroups.forEach((sgroup) => {
      if (
        sgroup.isMonomer &&
        sgroup.atoms.length === selectedOriginalAtoms.size &&
        sgroup.atoms.every((atomId) => selectedOriginalAtoms.has(atomId))
      ) {
        isExpanded = sgroup.isExpanded();
      }
    });

    return isExpanded;
  }

  private cloneMonomerStructureToPosition(
    struct: Struct,
    sourceSGroup: SGroup,
    targetCenter: Vec2,
    targetPosition: Vec2 | null,
    isTargetExpanded: boolean,
  ): SGroup | undefined {
    const sourceAtoms = SGroup.getAtoms(struct, sourceSGroup);
    const sourceCenter = this.getAtomsCenter(struct, sourceAtoms);

    if (!sourceCenter) {
      return undefined;
    }

    const replacementStruct = struct.clone(
      new Pile<number>(sourceAtoms),
      new Pile<number>(SGroup.getBonds(struct, sourceSGroup)),
      true,
      undefined,
      new Pile<number>(),
      new Pile<number>(),
      new Pile<number>(),
      new Pile<number>(),
      new Pile<number>(),
      undefined,
      true,
    );
    const shift = targetCenter.sub(sourceCenter);

    replacementStruct.atoms.forEach((atom) => {
      if (atom.pp) {
        atom.pp = atom.pp.add(shift);
      }
    });

    replacementStruct.sgroups.forEach((replacementSGroup) => {
      this.setMonomerExpandedState(replacementSGroup, isTargetExpanded);
      if (targetPosition) {
        replacementSGroup.pp = targetPosition;
      } else if (replacementSGroup.pp) {
        replacementSGroup.pp = replacementSGroup.pp.add(shift);
      }
    });

    const atomIdMap = new Map<number, number>();
    replacementStruct.mergeInto(
      struct,
      undefined,
      undefined,
      true,
      undefined,
      atomIdMap,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
    );

    const newAtomIds = new Set(atomIdMap.values());
    let replacementSGroup: SGroup | undefined;

    struct.sgroups.forEach((sgroup) => {
      if (
        !replacementSGroup &&
        sgroup.isMonomer &&
        sgroup.atoms.every((atomId) => newAtomIds.has(atomId))
      ) {
        replacementSGroup = sgroup;
      }
    });

    return replacementSGroup;
  }

  private reconnectMonomerExternalBonds(
    struct: Struct,
    sgroup: SGroup,
    externalBonds: MonomerExternalBond[],
  ) {
    const attachmentPoints = sgroup.getAttachmentPoints();

    externalBonds.forEach(({ bond, targetEndpoint, attachmentPointNumber }) => {
      if (!isNumber(attachmentPointNumber)) {
        return;
      }

      const attachmentPoint = attachmentPoints.find(
        (point) => point.attachmentPointNumber === attachmentPointNumber,
      );

      if (!attachmentPoint) {
        return;
      }

      if (targetEndpoint === 'begin') {
        bond.begin = attachmentPoint.atomId;
        bond.beginSuperatomAttachmentPointNumber = attachmentPointNumber;
      } else {
        bond.end = attachmentPoint.atomId;
        bond.endSuperatomAttachmentPointNumber = attachmentPointNumber;
      }

      const oppositeEndpoint = targetEndpoint === 'begin' ? 'end' : 'begin';
      const oppositeAtomId =
        oppositeEndpoint === 'begin' ? bond.begin : bond.end;
      const oppositeSGroup = struct.getGroupFromAtomId(oppositeAtomId);

      if (oppositeSGroup !== sgroup && oppositeSGroup?.isMonomer) {
        this.updateBondEndpointByAttachmentPoint(
          bond,
          oppositeEndpoint,
          oppositeSGroup,
        );
      }

      struct.bonds.add(bond);
    });
  }

  private replaceMatchingMonomerStructures(
    struct: Struct,
    newMonomer: BaseMonomer,
    originalType: KetMonomerClass,
    originalSymbol: string,
    isSourceExpanded: boolean,
    selectedSGroupIds?: number[],
  ) {
    let sourceSGroup: SGroup | undefined;

    struct.sgroups.forEach((sgroup) => {
      if ((sgroup as EditableSGroupMonomer).monomer === newMonomer) {
        sourceSGroup = sgroup;
      }
    });

    if (!sourceSGroup) {
      return;
    }

    const replacementSourceSGroup = sourceSGroup;
    this.setMonomerExpandedState(replacementSourceSGroup, isSourceExpanded);

    const restrictToIds = selectedSGroupIds ? new Set(selectedSGroupIds) : null;

    [...struct.sgroups.entries()].forEach(([sgId, sgroup]) => {
      const sgroupWithMonomer = sgroup as SGroup & EditableSGroupMonomer;
      const sgroupMonomer = sgroupWithMonomer.monomer;
      const { props, label } = sgroupMonomer?.monomerItem ?? {};
      const symbol = props?.MonomerCode ?? label;

      if (
        sgroup === replacementSourceSGroup ||
        symbol !== originalSymbol ||
        !sgroup.isMonomer ||
        props?.MonomerClass !== originalType
      ) {
        return;
      }

      // When the user had a specific subset of monomers selected, only replace
      // those — not all canvas instances.
      if (restrictToIds && !restrictToIds.has(sgId)) {
        return;
      }

      const targetAtoms = SGroup.getAtoms(struct, sgroup);
      const targetCenter = this.getAtomsCenter(struct, targetAtoms);
      if (!targetCenter) {
        return;
      }

      const externalBonds = this.getMonomerExternalBonds(struct, sgroup);
      const targetPosition = sgroup.pp ? new Vec2(sgroup.pp) : null;
      const isTargetExpanded = sgroup.isExpanded();

      this.deleteMonomerStructure(struct, sgroup);

      const replacementSGroup = this.cloneMonomerStructureToPosition(
        struct,
        replacementSourceSGroup,
        targetCenter,
        targetPosition,
        isTargetExpanded,
      );

      if (!replacementSGroup) {
        return;
      }

      this.reconnectMonomerExternalBonds(
        struct,
        replacementSGroup,
        externalBonds,
      );

      const replacementSGroupWithMonomer = replacementSGroup as SGroup &
        EditableSGroupMonomer;
      replacementSGroupWithMonomer.monomer = this.cloneMonomer(newMonomer);
      replacementSGroup.data.name = newMonomer.monomerItem.props.MonomerName;
      this.setMonomerExpandedState(replacementSGroup, isTargetExpanded);
    });
  }

  private async finishRnaPresetCreation(
    prepared: PreparedRnaPresetSave,
    phosphatePosition?: '3' | '5',
    isPresetSaveCurrent?: () => boolean,
  ) {
    if (this.pendingRnaPresetSave) {
      throw new Error('An RNA preset save is already in progress.');
    }
    this.pendingRnaPresetSave = prepared;
    try {
      const session = this.monomerCreationState;
      const request = session?.presetInitialValues;
      if (!session || !request)
        throw new Error('The RNA preset wizard is not active.');
      const wizardStruct = this.struct();
      const wizardSelection = this.selection();
      const original = this.originalStruct;
      const serializer = new KetSerializer();
      const originalSnapshot = serializer.serialize(original);
      const snapshotWizard = () =>
        JSON.stringify([
          serializer.serialize(wizardStruct),
          [
            ...(this.monomerCreationState?.rnaComponentAttachmentPoints ?? []),
          ].map(([role, points]) => [role, [...points]]),
        ]);
      const wizardSnapshot = snapshotWizard();
      const candidate = prepareRnaPresetCanvas(
        original,
        request,
        prepared,
        this.monomerWizardMacroAtomIds,
        this.rnaPresetWizardAutomaticShift,
        phosphatePosition,
      );
      const coreEditor = provideEditorInstance(this.ketcherId);
      if (!coreEditor)
        throw new Error('The RNA preset editor is no longer available.');
      const finishSession = this.onMonomerWizardFinish;
      const macroCanvas =
        finishSession && candidate
          ? coreEditor.prepareMonomerWizardCanvas(candidate)
          : undefined;
      const ketcher = ketcherProvider.getKetcher(this.ketcherId);
      await saveLibraryPreset(ketcher, prepared, async (publish) => {
        const complete = () => {
          if (
            this.monomerCreationState?.presetInitialValues !== request ||
            this.struct() !== wizardStruct ||
            this.originalStruct !== original ||
            serializer.serialize(original) !== originalSnapshot ||
            snapshotWizard() !== wizardSnapshot ||
            (isPresetSaveCurrent && !isPresetSaveCurrent()) ||
            (macroCanvas && !macroCanvas.isCurrent())
          )
            throw new Error('The original RNA preset canvas has changed.');
          const currentSession = this.monomerCreationState;
          let rollback: () => void = () => undefined;
          let action: Action | undefined;
          let command: Command | undefined;
          try {
            publish(() => {
              if (macroCanvas) {
                const applied = coreEditor.applyMonomerWizardCanvas(
                  macroCanvas.manager,
                );
                rollback = applied.rollback;
                command = applied.command;
              } else if (!finishSession) {
                rollback = () => {
                  this.render.monomerCreationState = currentSession;
                  if (this.struct() !== wizardStruct)
                    this.update(
                      fromNewCanvas(this.render.ctab, wizardStruct),
                      true,
                    );
                  this.selection(wizardSelection);
                };
                this.render.monomerCreationState = null;
                this.update(fromNewCanvas(this.render.ctab, original), true);
                if (candidate) {
                  action = fromNewCanvas(this.render.ctab, candidate);
                  this.update(action, true);
                }
              }
            });
          } catch (error) {
            rollback();
            throw error;
          }
          this.render.monomerCreationState = currentSession;
          // Publication is committed. Observer errors must not offer a duplicate retry.
          try {
            this.closeMonomerCreationWizard(false, false);
          } catch (error) {
            KetcherLogger.error(
              'Unable to notify the completed RNA preset wizard',
              error,
            );
          }
          try {
            if (command) EditorHistory.getInstance(coreEditor).update(command);
            else if (action) {
              this.addHistoryAction(action);
              this.selection(null);
            }
          } catch (error) {
            KetcherLogger.error(
              'Unable to notify the RNA preset canvas history',
              error,
            );
          }
        };
        if (finishSession) await finishSession(Boolean(candidate), complete);
        else complete();
      });
      this.onMonomerWizardFinish = undefined;
    } finally {
      this.pendingRnaPresetSave = undefined;
    }
  }

  async finishNewMonomersCreation(
    monomersData: FinishNewMonomersCreationData[],
    {
      rnaPresetName,
      phosphatePosition,
      presetSave,
      isPresetSaveCurrent,
    }: FinishNewMonomersCreationOptions = {},
  ) {
    if (presetSave)
      return this.finishRnaPresetCreation(
        presetSave,
        phosphatePosition,
        isPresetSaveCurrent,
      );
    const ketcher = ketcherProvider.getKetcher(this.ketcherId);
    const isRnaType = Boolean(rnaPresetName);
    const editAllInitialValues =
      this.monomerCreationState?.editInstanceInitialValues;

    const libraryItems = monomersData.map(({ monomerTemplate, monomerRef }) => {
      const { root: templateRoot, ...templateData } = monomerTemplate;
      const libraryItem = {
        root: {
          ...templateRoot,
        },
        [monomerRef]: {
          ...templateData,
        },
      };

      return libraryItem;
    });

    let ket = {
      root: {
        templates: libraryItems.map((libraryItem) => {
          return libraryItem.root.templates?.[0];
        }),
      },
    };

    libraryItems.forEach((libraryItem) => {
      ket = { ...libraryItem, ...ket };
    });

    if (isRnaType) {
      const templateId = monomersData
        .map((monomerData) => monomerData.monomerTemplate.id)
        .join('_');
      const templateRef = setMonomerGroupTemplatePrefix(templateId);
      const sugarMonomerTemplate = monomersData.find(
        ({ monomerTemplate }) =>
          monomerTemplate.class === KetMonomerClass.Sugar,
      )?.monomerTemplate;
      const phosphateMonomerTemplate = monomersData.find(
        ({ monomerTemplate }) =>
          monomerTemplate.class === KetMonomerClass.Phosphate,
      )?.monomerTemplate;
      const baseMonomerTemplate = monomersData.find(
        ({ monomerTemplate }) => monomerTemplate.class === KetMonomerClass.Base,
      )?.monomerTemplate;
      const rnaPresetConnections: IKetTemplateConnection[] = [];

      if (sugarMonomerTemplate && phosphateMonomerTemplate) {
        const sugarAttachmentPointId =
          phosphatePosition === '5'
            ? AttachmentPointName.R1
            : AttachmentPointName.R2;
        const phosphateAttachmentPointId =
          phosphatePosition === '5'
            ? AttachmentPointName.R2
            : AttachmentPointName.R1;

        rnaPresetConnections.push({
          connectionType: KetConnectionType.SINGLE,
          endpoint1: {
            templateId: setMonomerTemplatePrefix(sugarMonomerTemplate.id),
            attachmentPointId: sugarAttachmentPointId,
          },
          endpoint2: {
            templateId: setMonomerTemplatePrefix(phosphateMonomerTemplate.id),
            attachmentPointId: phosphateAttachmentPointId,
          },
        });
      }

      if (sugarMonomerTemplate && baseMonomerTemplate) {
        rnaPresetConnections.push({
          connectionType: KetConnectionType.SINGLE,
          endpoint1: {
            templateId: setMonomerTemplatePrefix(sugarMonomerTemplate.id),
            attachmentPointId: AttachmentPointName.R3,
          },
          endpoint2: {
            templateId: setMonomerTemplatePrefix(baseMonomerTemplate.id),
            attachmentPointId: AttachmentPointName.R1,
          },
        });
      }

      const libraryItem = {
        root: {
          templates: [getKetRef(templateRef)],
        },
        [templateRef]: {
          type: KetTemplateType.MONOMER_GROUP_TEMPLATE,
          class: KetMonomerClass.RNA,
          name: rnaPresetName,
          id: templateId,
          templates: [
            ...monomersData.map((monomerData) => {
              return getKetRef(monomerData.monomerRef);
            }),
          ],
          connections: rnaPresetConnections,
        },
      };

      ket.root.templates.push(getKetRef(templateRef));
      ket[templateRef] = libraryItem[templateRef];
    }
    const editorRoot = this.render.clientArea.closest<HTMLElement>(
      KETCHER_ROOT_NODE_CSS_SELECTOR,
    );
    const wasInert = editorRoot?.inert ?? false;
    // Keep the submitted structure and attachment points stable until the
    // library write settles. A failed write leaves the wizard ready to edit.
    if (editorRoot) editorRoot.inert = true;
    try {
      await ketcher.updateMonomersLibrary(JSON.stringify(ket), {
        format: 'ket',
        shouldPersist: true,
        needDispatchLibraryUpdateEvent: true,
      });
    } finally {
      if (editorRoot) editorRoot.inert = wasInert;
    }

    monomersData.forEach(({ monomer, monomerStructureInWizard, atomIdMap }) => {
      const reversedAtomIdMap = new Map<number, number>();

      for (const [key, value] of atomIdMap.entries()) {
        reversedAtomIdMap.set(value, key);
      }
      const sGroupAttachmentPoints =
        MacromoleculesConverter.convertMonomerAttachmentPointsToSGroupAttachmentPoints(
          monomer,
          reversedAtomIdMap,
        );

      const action = fromSgroupAddition(
        this.render.ctab,
        SGroup.TYPES.SUP,
        monomerStructureInWizard.atoms,
        { expanded: true },
        this.render.ctab.molecule.sgroups.newId(),
        sGroupAttachmentPoints,
        editAllInitialValues?.position ?? monomer.position,
        true,
        monomer.monomerItem.props.MonomerName,
        null,
        monomer,
      );

      this.render.ctab.molecule.clearFragments();
      this.render.ctab.molecule.markFragments();

      this.update(action);
    });

    // Collect external bonds (bonds crossing the selection boundary)
    const selectedOriginalAtoms = new Set(this.originalSelection.atoms ?? []);
    const sourceMonomerExpanded = this.getOriginalSelectedMonomerExpanded(
      selectedOriginalAtoms,
    );
    const externalBonds: Bond[] = [];
    this.originalStruct.bonds.forEach((bond) => {
      if (
        selectedOriginalAtoms.has(bond.begin) &&
        !selectedOriginalAtoms.has(bond.end)
      ) {
        externalBonds.push(bond);
      }
      if (
        selectedOriginalAtoms.has(bond.end) &&
        !selectedOriginalAtoms.has(bond.begin)
      ) {
        externalBonds.push(bond);
      }
    });

    // Build reverse mapping: original atom ID → wizard atom ID
    const originalToSelectedAtomsIdMap = new Map<number, number>();
    this.selectedToOriginalAtomsIdMap.forEach(
      (originalAtomId, selectedAtomId) => {
        originalToSelectedAtomsIdMap.set(originalAtomId, selectedAtomId);
      },
    );

    const structFromWizard = this.struct();

    // Keep monomer placement relative to the canvas while preserving
    // all wizard geometry edits by shifting the whole merged monomer.
    let monomerShiftVector: Vec2 | null = null;
    let matchedAtomsCount = 0;
    let totalShiftX = 0;
    let totalShiftY = 0;

    this.selectedToOriginalAtomsIdMap.forEach(
      (originalAtomId, selectedAtomId) => {
        const originalAtom = this.originalStruct.atoms.get(originalAtomId);
        const selectedAtom = structFromWizard.atoms.get(selectedAtomId);

        if (!originalAtom?.pp || !selectedAtom?.pp) {
          return;
        }

        totalShiftX += originalAtom.pp.x - selectedAtom.pp.x;
        totalShiftY += originalAtom.pp.y - selectedAtom.pp.y;
        matchedAtomsCount += 1;
      },
    );

    if (matchedAtomsCount > 0) {
      monomerShiftVector = new Vec2(
        totalShiftX / matchedAtomsCount,
        totalShiftY / matchedAtomsCount,
      );
    }

    const attachmentAtomIdsWithExternalBonds =
      this.monomerCreationState?.attachmentAtomIdsWithExternalBonds ??
      new Map<AttachmentPointName, [number, number]>();
    // Build new AP → attach atom ID map from the final assignedAttachmentPoints state.
    const finalAssignedAttachmentPoints = new Map<
      AttachmentPointName,
      number
    >();
    this.monomerCreationState?.assignedAttachmentPoints.forEach(
      ([attachAtomId], apName) => {
        finalAssignedAttachmentPoints.set(apName, attachAtomId);
      },
    );

    this.closeMonomerCreationWizard(false, false);
    const remainingAtomIdMap = new Map<number, number>();
    const remainingStruct = this.originalStruct.clone(
      new Pile(
        Array.from(this.originalStruct.atoms.keys()).filter(
          (atomId) => !selectedOriginalAtoms.has(atomId),
        ),
      ),
      undefined,
      false,
      remainingAtomIdMap,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
      new Pile(this.originalStruct.attachmentGroups.keys()),
    );
    const selectedSGroupIds = editAllInitialValues?.selectedSGroupIds;
    const remainingSelectedSGroupIds =
      selectedSGroupIds && selectedSGroupIds.length > 1
        ? selectedSGroupIds.flatMap((sgroupId) => {
            const originalSGroup = this.originalStruct.sgroups.get(sgroupId);
            const originalAtomId = originalSGroup?.atoms.find((atomId) =>
              remainingAtomIdMap.has(atomId),
            );
            const atomId = isNumber(originalAtomId)
              ? remainingAtomIdMap.get(originalAtomId)
              : undefined;
            const sgroup = isNumber(atomId)
              ? remainingStruct.getGroupFromAtomId(atomId)
              : undefined;
            return sgroup ? [sgroup.id] : [];
          })
        : undefined;
    const loadOriginalAction = fromNewCanvas(this.render.ctab, remainingStruct);
    this.update(loadOriginalAction, true);
    this.event.change.dispatch();

    // this.struct() defers render via setTimeout, so wait for that.
    this.finishMonomerWizardAfterMerge(() => {
      // Merge wizard struct (with SGroups) into the canvas molecule.
      const atomIdMap = new Map<number, number>();
      structFromWizard.mergeInto(
        this.struct(),
        undefined,
        undefined,
        undefined,
        undefined,
        atomIdMap,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
      );

      const struct = this.struct();

      if (monomerShiftVector) {
        atomIdMap.forEach((newAtomId) => {
          const atom = struct.atoms.get(newAtomId);
          if (atom?.pp) {
            atom.pp = atom.pp.add(monomerShiftVector);
          }
        });

        /*
         * `fromSgroupAddition` placed brand new monomers at the centre of their
         * wizard structure, i.e. in wizard coordinates, so their `pp` needs the
         * same shift as the atoms. `pp` is what the macromolecules converter
         * reads, so without this a newly created monomer jumps to wherever the
         * wizard happened to centre it. Edited instances are excluded: they
         * were given their original `pp` explicitly.
         */
        if (!editAllInitialValues?.position) {
          const mergedAtomIds = new Set(atomIdMap.values());
          struct.sgroups.forEach((sgroup) => {
            if (
              sgroup.pp &&
              sgroup.atoms.length > 0 &&
              sgroup.atoms.every((atomId) => mergedAtomIds.has(atomId))
            ) {
              sgroup.pp = sgroup.pp.add(monomerShiftVector);
            }
          });
        }
      }

      externalBonds.forEach((bond) => {
        const isBeginSelected = selectedOriginalAtoms.has(bond.begin);
        const isEndSelected = selectedOriginalAtoms.has(bond.end);

        // Only bonds with exactly one endpoint inside the selection are
        // external bonds that must be reconciled.
        if (isBeginSelected === isEndSelected) {
          return;
        }

        const remappedBond = bond.clone();
        const outsideEndpoint = isBeginSelected ? 'end' : 'begin';
        const outsideAtomId = remainingAtomIdMap.get(bond[outsideEndpoint]);
        assert(isNumber(outsideAtomId));
        remappedBond[outsideEndpoint] = outsideAtomId;
        this.reconcileExternalBonds(
          attachmentAtomIdsWithExternalBonds,
          finalAssignedAttachmentPoints,
          struct,
          remappedBond,
          atomIdMap,
          originalToSelectedAtomsIdMap,
          isBeginSelected ? 'begin' : 'end',
        );
      });

      // Fix attachment point numbers on inter-monomer bonds.
      struct.bonds.forEach((bond) => {
        const fromSgroup = struct.getGroupFromAtomId(bond.begin);
        const toSgroup = struct.getGroupFromAtomId(bond.end);

        if (fromSgroup && fromSgroup !== toSgroup && fromSgroup.isMonomer) {
          this.updateBondEndpointByAttachmentPoint(bond, 'begin', fromSgroup);
        }

        if (toSgroup && toSgroup !== fromSgroup && toSgroup.isMonomer) {
          this.updateBondEndpointByAttachmentPoint(bond, 'end', toSgroup);
        }
      });

      if (editAllInitialValues?.editMode && monomersData.length === 1) {
        struct.sgroups.forEach((sgroup) => {
          if (
            (sgroup as EditableSGroupMonomer).monomer ===
            monomersData[0].monomer
          ) {
            this.setMonomerExpandedState(sgroup, sourceMonomerExpanded);
          }
        });
      }

      if (
        editAllInitialValues?.editMode === 'all' &&
        monomersData.length === 1 &&
        editAllInitialValues.originalType &&
        editAllInitialValues.originalSymbol
      ) {
        this.replaceMatchingMonomerStructures(
          struct,
          monomersData[0].monomer,
          editAllInitialValues.originalType,
          editAllInitialValues.originalSymbol,
          sourceMonomerExpanded,
          remainingSelectedSGroupIds,
        );
        struct.sGroupsRecalcCrossBonds();
      }

      const mergedStruct = this.struct().clone(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
      );
      // Cloning retains fragments, whose stereo-atom lists may predate import.
      mergedStruct.atoms.forEach((atom, atomId) => {
        if (atom.stereoLabel) {
          mergedStruct.frags
            .get(atom.fragment)
            ?.updateStereoAtom(mergedStruct, atomId, atom.fragment, true);
        }
      });
      // Record a swap from the untouched original, not the intermediate merge.
      this.update(fromNewCanvas(this.render.ctab, this.originalStruct), true);
      this.struct(mergedStruct, false);

      const createdMonomers = new Set(
        monomersData.map(({ monomer }) => monomer),
      );
      const selectedAtoms = new Set<number>();
      const selectedBonds = new Set<number>();
      const finalStruct = this.struct();

      finalStruct.sgroups.forEach((sgroup) => {
        const sgroupMonomer = (sgroup as { monomer?: unknown }).monomer;
        if (
          !sgroup.isMonomer ||
          !createdMonomers.has(sgroupMonomer as BaseMonomer)
        ) {
          return;
        }

        SGroup.getAtoms(finalStruct, sgroup).forEach((atomId) => {
          selectedAtoms.add(atomId);
        });
        SGroup.getBonds(finalStruct, sgroup).forEach((bondId) => {
          selectedBonds.add(bondId);
        });
      });

      if (selectedAtoms.size > 0 || selectedBonds.size > 0) {
        this.selection({
          atoms: [...selectedAtoms],
          bonds: [...selectedBonds],
        });
      }
    });
  }

  /**
  Deletes macro-canvas bonds (PolymerBond / MonomerToAtomBond) for attachment
  points that were in use at wizard-open time but are no longer present in the
  new monomer template saved by the wizard.

  "Moved" APs (same name, different atom) do not require macro-canvas bond
  changes — the PolymerBond continues to reference the monomer by AP name.
  The micromolecule struct bond endpoint is already corrected by
  updateBondEndpointByAttachmentPoint.
  */

  private reconcileExternalBonds(
    attachmentAtomIdsWithExternalBonds: Map<
      AttachmentPointName,
      [number, number]
    >,
    finalAssignedAttachmentPoints: Map<AttachmentPointName, number>,
    struct: Struct,
    bond: Bond,
    newAtomIdMap: Map<number, number>,
    originalToSelectedAtomsIdMap: Map<number, number>,
    selectedEndpoint: 'begin' | 'end',
  ) {
    // The selected atom is the one inside the wizard selection; the external
    // bond keeps its opposite endpoint and gets its selected endpoint remapped
    // to the correct atom in the merged struct.
    const selectedOriginalAtomId = bond[selectedEndpoint];
    const selectedWizardAtomId = originalToSelectedAtomsIdMap.get(
      selectedOriginalAtomId,
    );

    const oldAttachmentPointName = this.findAttachmentPointForAtom(
      attachmentAtomIdsWithExternalBonds,
      selectedWizardAtomId,
    );

    const newAttachmentAtomId = oldAttachmentPointName
      ? finalAssignedAttachmentPoints.get(oldAttachmentPointName)
      : undefined;

    // The attachment point that carried this bond no longer exists: drop it.
    if (!isNumber(newAttachmentAtomId)) {
      this.deleteBond(struct, bond);
      return;
    }

    // The attachment point moved to a different atom: re-point the bond there.
    if (newAttachmentAtomId !== selectedWizardAtomId) {
      this.rebindExternalBondEndpoint(
        struct,
        bond,
        selectedEndpoint,
        newAtomIdMap.get(newAttachmentAtomId),
      );
      return;
    }

    // The attachment point stayed on the same atom: re-establish the original
    // bond, remapping the selected endpoint to its atom in the merged struct.
    this.rebindExternalBondEndpoint(
      struct,
      bond,
      selectedEndpoint,
      isNumber(selectedWizardAtomId)
        ? newAtomIdMap.get(selectedWizardAtomId)
        : undefined,
    );
  }

  /**
  Finds the attachment point name whose attachment atom matches the given
  wizard atom id, or undefined when none matches.
  */
  private findAttachmentPointForAtom(
    attachmentAtomIdsWithExternalBonds: Map<
      AttachmentPointName,
      [number, number]
    >,
    wizardAtomId: number | undefined,
  ): AttachmentPointName | undefined {
    if (!isNumber(wizardAtomId)) {
      return undefined;
    }

    for (const [
      attachmentPointName,
      [attachmentAtomId],
    ] of attachmentAtomIdsWithExternalBonds) {
      if (attachmentAtomId === wizardAtomId) {
        return attachmentPointName;
      }
    }

    return undefined;
  }

  /**
  Adds a clone of the bond with the given endpoint re-pointed to the provided
  merged-struct atom. No-op when the target atom id is unknown.
  */
  private rebindExternalBondEndpoint(
    struct: Struct,
    bond: Bond,
    endpoint: 'begin' | 'end',
    newAtomId: number | undefined,
  ) {
    if (!isNumber(newAtomId)) {
      return;
    }

    const newBond = bond.clone();
    newBond[endpoint] = newAtomId;
    struct.bonds.add(newBond);
  }

  /**
  Removes the bond from the struct if it is still present.
  */
  private deleteBond(struct: Struct, bond: Bond) {
    const bondId = struct.bonds.keyOf(bond);
    if (bondId === null) {
      return;
    }

    struct.bonds.delete(bondId);
  }

  reassignAttachmentPointLeavingAtom(
    name: AttachmentPointName,
    newLeavingAtomId: number,
  ) {
    assert(this.monomerCreationState);

    const atomPair =
      this.monomerCreationState.assignedAttachmentPoints.get(name);
    assert(atomPair);

    const [attachmentAtomId, currentLeavingAtomId] = atomPair;

    let leavingAtomIdToUse = newLeavingAtomId;
    let additionalAction: Action | null = null;
    if (newLeavingAtomId === -1) {
      const [bondAdditionAction, , endAtomId] = fromBondAddition(
        this.render.ctab,
        { type: Bond.PATTERN.TYPE.SINGLE, stereo: Bond.PATTERN.STEREO.NONE },
        attachmentAtomId,
        { label: AtomLabel.H },
      );

      additionalAction = bondAdditionAction;
      leavingAtomIdToUse = endAtomId;
    }

    let finalAction = new Action([
      new ReassignLeavingAtomOperation(
        this.monomerCreationState,
        name,
        attachmentAtomId,
        leavingAtomIdToUse,
        currentLeavingAtomId,
      ),
    ]).perform(this.render.ctab);

    if (additionalAction) {
      finalAction = finalAction.mergeWith(additionalAction);
    }

    this.update(finalAction);
  }

  reassignAttachmentPoint(
    currentName: AttachmentPointName,
    newName: AttachmentPointName,
  ) {
    assert(this.monomerCreationState);

    const action = new Action([
      new ReassignAttachmentPointOperation(
        this.monomerCreationState,
        currentName,
        newName,
      ),
    ]).perform(this.render.ctab);

    this.update(action);
  }

  changeLeavingAtomLabel(
    name: AttachmentPointName,
    newLeavingAtomLabel: AtomLabel,
  ) {
    assert(this.monomerCreationState);

    const atomPair =
      this.monomerCreationState.assignedAttachmentPoints.get(name);
    assert(atomPair);

    const [, leavingAtomId] = atomPair;
    const leavingAtom = this.struct().atoms.get(leavingAtomId);
    assert(leavingAtom);

    // Don't do anything if the label is the same
    if (leavingAtom.label === newLeavingAtomLabel) {
      return;
    }

    // Change the atom label using fromAtomsAttrs
    const action = fromAtomsAttributes(
      this.render.ctab,
      leavingAtomId,
      { label: newLeavingAtomLabel },
      false,
    );

    this.update(action);
  }

  removeAttachmentPoint(name: AttachmentPointName) {
    assert(this.monomerCreationState);

    const atomPair =
      this.monomerCreationState.assignedAttachmentPoints.get(name);
    assert(atomPair);

    const [attachmentAtomId] = atomPair;

    const potentialLeavingAtoms = new Set(
      this.findPotentialLeavingAtoms(attachmentAtomId).map((atom) => {
        const atomId = this.struct().atoms.keyOf(atom);
        assert(atomId !== null);
        return atomId;
      }),
    );

    const action = new Action([
      new RemoveAttachmentPointOperation(
        this.monomerCreationState,
        name,
        potentialLeavingAtoms,
      ),
    ]).perform(this.render.ctab);

    this.update(action);
  }

  cleanupCloseAttachmentPointEditPopup() {
    assert(this.monomerCreationState);

    this.monomerCreationState.clickedAttachmentPoint = null;
    this.render.update(true);
  }

  setProblematicAttachmentPoints(problematicPoints: Set<AttachmentPointName>) {
    assert(this.monomerCreationState);

    this.monomerCreationState.problematicAttachmentPoints = problematicPoints;
    this.monomerCreationState = { ...this.monomerCreationState };
    this.render.update(true);
  }

  setProblematicAtoms(problematicAtoms: Set<number>) {
    if (!this.monomerCreationState) {
      KetcherLogger.error(
        'Can not set problematic atoms. There is no monomerCreationState',
      );

      return;
    }

    this.monomerCreationState.problematicAtoms = problematicAtoms;
    this.monomerCreationState = { ...this.monomerCreationState };
    this.render.update(true);
  }

  highlightAttachmentPoint(name: AttachmentPointName | null) {
    if (!name) {
      this.render.ctab.setSelection(null);
      return;
    }

    assert(this.monomerCreationState);

    const atomPair =
      this.monomerCreationState.assignedAttachmentPoints.get(name);
    assert(atomPair);

    let selection: Selection = {
      atoms: [...atomPair],
    };

    const [attachmentAtomId, leavingAtomId] = atomPair;
    const bondId = this.struct().bonds.find((_, bond) => {
      return (
        (bond.begin === attachmentAtomId && bond.end === leavingAtomId) ||
        (bond.begin === leavingAtomId && bond.end === attachmentAtomId)
      );
    });

    if (bondId !== null) {
      selection = {
        ...selection,
        bonds: [bondId],
      };
    }

    this.render.ctab.setSelection(selection);
  }

  findPotentialLeavingAtoms(attachmentAtomId: number) {
    const bondsToOutside = this.struct().bonds.filter((_, bond) => {
      return (
        (attachmentAtomId === bond.begin && attachmentAtomId !== bond.end) ||
        (attachmentAtomId === bond.end && attachmentAtomId !== bond.begin)
      );
    });

    const potentialLeavingAtoms: Atom[] = [];
    bondsToOutside.forEach((bond) => {
      if (!Editor.isBondSuitableForAttachmentPoint(bond)) {
        return;
      }

      const atomIdToUse =
        attachmentAtomId === bond.begin ? bond.end : bond.begin;

      const atom = this.struct().atoms.get(atomIdToUse);
      assert(atom);

      if (atom.neighbors.length === 1) {
        potentialLeavingAtoms.push(atom);
      }
    });

    return potentialLeavingAtoms;
  }

  private getRnaComponentForAtom(atomId: number): RnaPresetComponentKey | null {
    const rnaComponentAtoms = this.monomerCreationState?.rnaComponentAtoms;

    if (!rnaComponentAtoms) {
      return null;
    }

    for (const [componentKey, componentData] of rnaComponentAtoms.entries()) {
      if (componentData.atoms.includes(atomId)) {
        return componentKey;
      }
    }

    return null;
  }

  private canAssignRnaComponent(bond: Bond) {
    if (!this.monomerCreationState?.rnaComponentAtoms) {
      return false;
    }

    const beginAtomRnaComponent = this.getRnaComponentForAtom(bond.begin);
    const endAtomRnaComponent = this.getRnaComponentForAtom(bond.end);

    // Can assign if only one of the atoms belongs to an RNA component
    if (
      (!beginAtomRnaComponent && !endAtomRnaComponent) ||
      (beginAtomRnaComponent &&
        endAtomRnaComponent &&
        beginAtomRnaComponent !== endAtomRnaComponent)
    ) {
      return false;
    }

    const rnaComponentToAssign = beginAtomRnaComponent ?? endAtomRnaComponent;
    const struct = this.struct();
    const atomIdToStartFrom = beginAtomRnaComponent ? bond.end : bond.begin;
    const visitedAtomIds = new Set<number>();
    const atomsToCheck = [atomIdToStartFrom];
    let hasConnectionToAnotherComponent = false;
    let hasConnectionToOriginalStructure = false;

    visitedAtomIds.add(atomIdToStartFrom);

    while (atomsToCheck.length > 0) {
      const currentAtomId = atomsToCheck.pop();
      const currentAtom = isNumber(currentAtomId)
        ? struct.atoms.get(currentAtomId)
        : undefined;

      if (!currentAtom) {
        continue;
      }

      currentAtom?.neighbors.forEach((neighbor) => {
        const halfBond = struct.halfBonds.get(neighbor);

        if (
          hasConnectionToAnotherComponent ||
          hasConnectionToOriginalStructure
        ) {
          return;
        }

        if (!halfBond) {
          KetcherLogger.warn('Half-bond not found in structure');

          return;
        }

        const neighborAtomId =
          halfBond.begin === currentAtomId ? halfBond.end : halfBond.begin;

        if (visitedAtomIds.has(neighborAtomId)) {
          return;
        }

        visitedAtomIds.add(neighborAtomId);

        const neighborAtomRnaComponent =
          this.getRnaComponentForAtom(neighborAtomId);

        if (neighborAtomRnaComponent === rnaComponentToAssign) {
          return;
        }

        if (
          neighborAtomRnaComponent &&
          neighborAtomRnaComponent !== rnaComponentToAssign
        ) {
          hasConnectionToAnotherComponent = true;

          return;
        }

        const originalAtomId =
          this.selectedToOriginalAtomsIdMap.get(neighborAtomId);

        if (
          isNumber(originalAtomId) &&
          this.originalStruct.atoms.has(originalAtomId)
        ) {
          hasConnectionToOriginalStructure = true;

          return;
        }

        atomsToCheck.push(neighborAtomId);
        visitedAtomIds.add(neighborAtomId);
      });
    }

    if (hasConnectionToAnotherComponent || hasConnectionToOriginalStructure) {
      return false;
    }

    return true;
  }

  /**
  Auto-assigns atoms to RNA preset components when new bonds are added.
  If one atom belongs to a component and the other doesn't belong to any,
  the unassigned atom (and the bond) is added to the same component.
  */
  private autoAssignAtomToRnaComponent(bondId: number) {
    const rnaComponentAtoms = this.monomerCreationState?.rnaComponentAtoms;

    if (!rnaComponentAtoms) {
      return;
    }

    const struct = this.struct();
    const bond = struct.bonds.get(bondId);

    if (!bond) {
      KetcherLogger.warn('Bond not found in structure');

      return;
    }

    const beginAtomComponent = this.getRnaComponentForAtom(bond.begin);
    const endAtomComponent = this.getRnaComponentForAtom(bond.end);
    const componentToMark = beginAtomComponent ?? endAtomComponent;

    if (!componentToMark) {
      return;
    }

    const atomsIdsToMark: number[] = [];
    const bondIdsToMark: number[] = [];
    const bondIdsToCheck = [bondId];
    const visitedBonds = new Set<number>();

    while (bondIdsToCheck.length > 0) {
      const currentBondId = bondIdsToCheck.pop();
      const currentBond = isNumber(currentBondId)
        ? struct.bonds.get(currentBondId)
        : undefined;

      if (
        !currentBond ||
        !isNumber(currentBondId) ||
        visitedBonds.has(currentBondId)
      ) {
        continue;
      }

      bondIdsToMark.push(currentBondId);
      visitedBonds.add(currentBondId);

      const beginAtom = struct.atoms.get(currentBond.begin);
      const endAtom = struct.atoms.get(currentBond.end);
      const beginAtomRnaComponent = this.getRnaComponentForAtom(
        currentBond.begin,
      );
      const endAtomRnaComponent = this.getRnaComponentForAtom(currentBond.end);
      const atomsToContinue: Atom[] = [];

      if (beginAtom && beginAtomRnaComponent !== componentToMark) {
        atomsIdsToMark.push(currentBond.begin);
        atomsToContinue.push(beginAtom);
      }

      if (endAtom && endAtomRnaComponent !== componentToMark) {
        atomsIdsToMark.push(currentBond.end);
        atomsToContinue.push(endAtom);
      }

      atomsToContinue.forEach((atom) => {
        atom.neighbors.forEach((halfBondId) => {
          const halfBond = struct.halfBonds.get(halfBondId);

          if (!halfBond) {
            KetcherLogger.warn('Half-bond not found in structure');

            return;
          }

          const nextBondId = halfBond.bid;
          const nextBond = struct.bonds.get(nextBondId);

          if (!nextBond || bondIdsToCheck.includes(nextBondId)) {
            KetcherLogger.warn('Bond not found in structure');

            return;
          }

          bondIdsToCheck.push(nextBondId);
        });
      });
    }

    this.addAtomsAndBondsToRnaComponent(
      componentToMark,
      atomsIdsToMark,
      bondIdsToMark,
    );
  }

  private updateRnaComponentStructureState(
    componentKey: RnaPresetComponentKey,
    updatedAtoms: number[],
    updatedBonds: number[],
  ) {
    // Update the state
    this.monomerCreationState?.rnaComponentAtoms?.set(componentKey, {
      atoms: updatedAtoms,
      bonds: updatedBonds,
    });

    // Fire an event so the wizard can update its state
    const eventData: ComponentStructureUpdateData = {
      componentKey,
      atomIds: updatedAtoms,
      bondIds: updatedBonds,
    };
    globalThis.dispatchEvent(
      new CustomEvent(MonomerCreationComponentStructureUpdateEvent, {
        detail: eventData,
      }),
    );
  }

  /**
  Adds an atom and bond to an RNA preset component and fires an event
  so the wizard can update its state.
  */
  private addAtomsAndBondsToRnaComponent(
    componentKey: RnaPresetComponentKey,
    atomIds: number[],
    bondIds: number[],
  ) {
    if (!this.monomerCreationState?.rnaComponentAtoms) {
      return;
    }

    const componentData =
      this.monomerCreationState.rnaComponentAtoms.get(componentKey);
    if (!componentData) {
      return;
    }

    // Add the new atom and bond if not already present
    const updatedAtoms = [...componentData.atoms];
    const updatedBonds = [...componentData.bonds];

    atomIds.forEach((atomId) => {
      if (!updatedAtoms.includes(atomId)) {
        updatedAtoms.push(atomId);
      }
    });

    bondIds.forEach((bondId) => {
      if (!updatedBonds.includes(bondId)) {
        updatedBonds.push(bondId);
      }
    });

    this.updateRnaComponentStructureState(
      componentKey,
      updatedAtoms,
      updatedBonds,
    );
  }

  private removeAtomsAndBondsFromRnaComponents(
    atomIds: number[],
    bondIds: number[],
  ) {
    if (!this.monomerCreationState?.rnaComponentAtoms) {
      return;
    }

    for (const [
      componentKey,
      componentData,
    ] of this.monomerCreationState.rnaComponentAtoms.entries()) {
      const updatedAtoms = componentData.atoms.filter(
        (atomId) => !atomIds.includes(atomId),
      );
      const updatedBonds = componentData.bonds.filter(
        (bondId) => !bondIds.includes(bondId),
      );

      this.updateRnaComponentStructureState(
        componentKey,
        updatedAtoms,
        updatedBonds,
      );
    }
  }

  private subscribeToChangeEventInMonomerCreationWizard() {
    if (this.changeEventSubscriber) {
      return;
    }

    const handleChangeEvent = (data: ChangeEventData[] = []) => {
      if (!this.isMonomerCreationWizardActive) {
        return;
      }

      if (data.length === 0) {
        return;
      }

      this.collectChangesForMonomerCreationStateInvalidation(data);
    };

    this.changeEventSubscriber = this.subscribe('change', handleChangeEvent);
  }

  private unsubscribeFromChangeEventInMonomerCreationWizard() {
    if (!this.changeEventSubscriber) {
      return;
    }

    this.unsubscribe('change', this.changeEventSubscriber);
    this.changeEventSubscriber = null;
  }

  private collectChangesForMonomerCreationStateInvalidation(
    data: ChangeEventData[],
  ) {
    if (!this.monomerCreationState) {
      return;
    }

    const changesMap = new Map<string, Set<number>>();

    data.forEach((entry) => {
      switch (entry.operation) {
        case OperationType.ATOM_ADD:
        case OperationType.ATOM_DELETE:
        case OperationType.ATOM_ATTR:
        case OperationType.BOND_ADD:
        case OperationType.BOND_DELETE:
        case OperationType.BOND_ATTR: {
          if (entry.id !== undefined) {
            const existingChanges = changesMap.get(entry.operation);
            if (existingChanges) {
              existingChanges.add(entry.id);
            } else {
              changesMap.set(entry.operation, new Set([entry.id]));
            }
          }
          break;
        }
      }
    });

    this.invalidateMonomerCreationWizardState(changesMap);
  }

  private invalidateMonomerCreationWizardState(
    changesMap: Map<string, Set<number>>,
  ) {
    if (!this.monomerCreationState) {
      return;
    }

    const state = this.monomerCreationState;
    const pointMaps = state.rnaComponentAttachmentPoints
      ? [...state.rnaComponentAttachmentPoints].map(([key, points]) => ({
          points,
          problematicPoints:
            state.rnaComponentProblematicAttachmentPoints?.get(key) ??
            state.problematicAttachmentPoints,
        }))
      : [
          {
            points: state.assignedAttachmentPoints,
            problematicPoints: state.problematicAttachmentPoints,
          },
        ];
    const assignedPoints = () =>
      pointMaps.flatMap(({ points, problematicPoints }) =>
        [...points].map(([name, pair]) => ({
          name,
          pair,
          points,
          problematicPoints,
        })),
      );

    for (const [operation, ids] of changesMap.entries()) {
      switch (operation) {
        case OperationType.ATOM_DELETE: {
          {
            // Invalidate assigned attachment points – check if any of the atoms in the atom pair is deleted
            const attachmentPointsToInvalidate = assignedPoints().filter(
              ({ pair }) => ids.has(pair[0]) || ids.has(pair[1]),
            );

            if (!attachmentPointsToInvalidate) {
              continue;
            }

            attachmentPointsToInvalidate.forEach(
              ({ name: attachmentPointName, pair: atomPair, points }) => {
                const [attachmentAtomId, leavingAtomId] = atomPair;
                if (ids.has(attachmentAtomId)) {
                  // If attachment atom is deleted, remove the entire entry
                  points.delete(attachmentPointName);
                } else if (ids.has(leavingAtomId)) {
                  // If leaving atom is deleted, try to find another suitable leaving atom
                  const potentialLeavingAtoms =
                    this.findPotentialLeavingAtoms(attachmentAtomId);
                  if (potentialLeavingAtoms.length === 0) {
                    // If no suitable leaving atom is found, remove the entire entry
                    points.delete(attachmentPointName);
                  } else {
                    // If a suitable leaving atom is found, update the entry with the new leaving atom
                    const newLeavingAtomId = this.struct().atoms.keyOf(
                      potentialLeavingAtoms[0],
                    );
                    assert(newLeavingAtomId !== null);
                    points.set(attachmentPointName, [
                      attachmentAtomId,
                      newLeavingAtomId,
                    ]);
                  }
                }
              },
            );

            // Invalidate potential attachment points
            const potentialAttachmentPointsToInvalidate = [
              ...this.monomerCreationState.potentialAttachmentPoints.entries(),
            ];

            potentialAttachmentPointsToInvalidate.forEach(
              ([attachmentAtomId, leavingAtomIds]) => {
                // If the attachment atom is deleted, remove the entire entry
                if (ids.has(attachmentAtomId)) {
                  this.monomerCreationState?.potentialAttachmentPoints.delete(
                    attachmentAtomId,
                  );
                } else {
                  // If any leaving atoms are deleted, remove them from the set
                  const updatedLeavingAtomIds = new Set(
                    [...leavingAtomIds].filter((id) => !ids.has(id)),
                  );

                  // If no leaving atoms remain, remove the entire entry
                  if (updatedLeavingAtomIds.size === 0) {
                    this.monomerCreationState?.potentialAttachmentPoints.delete(
                      attachmentAtomId,
                    );
                  } else {
                    // Update the set with remaining leaving atoms
                    this.monomerCreationState?.potentialAttachmentPoints.set(
                      attachmentAtomId,
                      updatedLeavingAtomIds,
                    );
                  }
                }
              },
            );

            this.removeAtomsAndBondsFromRnaComponents([...ids.values()], []);
          }
          break;
        }

        case OperationType.BOND_ATTR: {
          for (const id of ids.values()) {
            const bond = this.struct().bonds.get(id);
            assert(bond);

            // Handle assigned attachment points
            const attachmentPointWithBond = assignedPoints().find(
              ({ pair: atomPair }) => {
                return (
                  (bond.begin === atomPair[0] && bond.end === atomPair[1]) ||
                  (bond.begin === atomPair[1] && bond.end === atomPair[0])
                );
              },
            );

            // If bond between attachment atom and leaving atom becomes non-suitable, mark the AP as problematic
            if (attachmentPointWithBond) {
              if (Editor.isBondSuitableForAttachmentPoint(bond)) {
                attachmentPointWithBond.problematicPoints.delete(
                  attachmentPointWithBond.name,
                );
              } else {
                attachmentPointWithBond.problematicPoints.add(
                  attachmentPointWithBond.name,
                );
              }
            }

            // Handle potential attachment points
            // If bond becomes non-suitable, we need to remove the leaving atom from potential attachment points
            if (!Editor.isBondSuitableForAttachmentPoint(bond)) {
              this.monomerCreationState.potentialAttachmentPoints.forEach(
                (leavingAtomIds, attachmentAtomId) => {
                  const updatedLeavingAtomIds = new Set(leavingAtomIds);

                  // Check if this bond connects the attachment atom to any of its potential leaving atoms
                  const bondFromAttachmentAtom =
                    bond.begin === attachmentAtomId &&
                    leavingAtomIds.has(bond.end);
                  const bondToAttachmentAtom =
                    bond.end === attachmentAtomId &&
                    leavingAtomIds.has(bond.begin);
                  // If so, remove the leaving atom from the set
                  if (bondFromAttachmentAtom || bondToAttachmentAtom) {
                    updatedLeavingAtomIds.delete(
                      bondFromAttachmentAtom ? bond.end : bond.begin,
                    );
                  }

                  if (updatedLeavingAtomIds.size === 0) {
                    // If no leaving atoms remain, remove the entire entry
                    this.monomerCreationState?.potentialAttachmentPoints.delete(
                      attachmentAtomId,
                    );
                  } else {
                    // Update the set with remaining leaving atoms
                    this.monomerCreationState?.potentialAttachmentPoints.set(
                      attachmentAtomId,
                      updatedLeavingAtomIds,
                    );
                  }
                },
              );
            }
          }
          break;
        }

        case OperationType.BOND_ADD: {
          for (const id of ids.values()) {
            const bond = this.struct().bonds.get(id);
            assert(bond);

            // Handle assigned attachment points - existing logic
            const attachmentPointWithBondToLeavingAtom = assignedPoints().find(
              ({ pair: [attachmentAtomId, leavingAtomId] }) => {
                return (
                  (bond.begin === leavingAtomId &&
                    bond.end !== attachmentAtomId) ||
                  (bond.end === leavingAtomId &&
                    bond.begin !== attachmentAtomId)
                );
              },
            );

            if (attachmentPointWithBondToLeavingAtom) {
              attachmentPointWithBondToLeavingAtom.points.delete(
                attachmentPointWithBondToLeavingAtom.name,
              );
            }

            /*
             * Handle potential attachment points.
             * A suitable bond makes its terminal end a leaving group candidate
             * for the other end — including when that other end was not a
             * candidate attachment atom before, e.g. an atom drawn inside the
             * wizard on a previously saturated chain end.
             */
            if (Editor.isBondSuitableForAttachmentPoint(bond)) {
              const { potentialAttachmentPoints } = this.monomerCreationState;
              const assignedAtomIds = new Set<number>();
              assignedPoints().forEach(
                ({ pair: [attachmentAtomId, leavingAtomId] }) => {
                  assignedAtomIds.add(attachmentAtomId);
                  assignedAtomIds.add(leavingAtomId);
                },
              );

              (
                [
                  [bond.begin, bond.end],
                  [bond.end, bond.begin],
                ] as const
              ).forEach(([attachmentAtomId, leavingAtomId]) => {
                const leavingAtom = this.struct().atoms.get(leavingAtomId);

                if (
                  leavingAtom?.neighbors.length !== 1 ||
                  assignedAtomIds.has(leavingAtomId)
                ) {
                  return;
                }

                const leavingAtomIds =
                  potentialAttachmentPoints.get(attachmentAtomId);
                potentialAttachmentPoints.set(
                  attachmentAtomId,
                  leavingAtomIds
                    ? new Set(leavingAtomIds).add(leavingAtomId)
                    : new Set([leavingAtomId]),
                );
              });
            }

            // Handle RNA preset component auto-assignment
            // When a new bond is added, auto-assign atoms to their connected component
            if (this.canAssignRnaComponent(bond)) {
              this.autoAssignAtomToRnaComponent(id);
            }
          }
          break;
        }

        case OperationType.BOND_DELETE: {
          this.removeAtomsAndBondsFromRnaComponents([], [...ids.values()]);

          break;
        }

        default: {
          break;
        }
      }
    }

    this.monomerCreationState = { ...this.monomerCreationState };
  }

  public setRnaMonomerCreationMode(isActive: boolean) {
    if (!this.monomerCreationState) {
      KetcherLogger.warn('Monomer creation state is not initialized');

      return;
    }

    this.monomerCreationState.isRnaPresetMode = isActive;
  }

  selection(ci?: Selection | 'all' | 'descriptors' | null) {
    if (arguments.length === 0) {
      return this._selection;
    }

    let ReStruct = this.render.ctab;
    let shouldSelectAll = false;
    this._selection = null;
    let resolvedCi: Record<string, number[]> | null;
    resolvedCi =
      typeof ci === 'object' && ci !== null
        ? (ci as Record<string, number[]>)
        : null;

    if (ci === 'all') {
      shouldSelectAll = true;
      // TODO: better way will be this.struct()
      resolvedCi = structObjects.reduce(
        (res, key) => {
          res[key] = [...ReStruct[key].keys()];
          return res;
        },
        {} as Record<string, number[]>,
      );
    }

    if (ci === 'descriptors') {
      ReStruct = this.render.ctab;
      resolvedCi = { sgroupData: [...ReStruct.sgroupData.keys()] };
    }

    if (resolvedCi) {
      const res: Selection = {};

      Object.keys(resolvedCi).forEach((key) => {
        if (resolvedCi[key]?.length > 0)
          // TODO: deep merge
          res[key] = [...resolvedCi[key]];
      });

      if (Object.keys(res).length > 0) {
        this._selection = res;
      }
      const stereoFlags = selectStereoFlagsIfNecessary(
        this.struct().atoms,
        this.explicitSelected().atoms ?? [],
      );
      if (stereoFlags.length > 0) {
        if (this._selection?.enhancedFlags) {
          this._selection.enhancedFlags = [
            ...new Set([...this._selection.enhancedFlags, ...stereoFlags]),
          ];
        } else {
          res.enhancedFlags = stereoFlags;
        }
      }
    }

    this.render.ctab.setSelection(this._selection);
    this.event.selectionChange.dispatch(this._selection);

    if (shouldSelectAll) {
      this.rotateController.rerender();
    } else if (this._selection === null) {
      this.rotateController.clean();
    }

    this.render.update(false, null);
    return this._selection;
  }

  hover(ci: HoverTarget | null, newTool?: Tool | null, event?: PointerEvent) {
    const tool = newTool ?? this._tool;

    const hoverState = (tool as unknown as { ci?: HoverTarget })?.ci;
    let isSameHoverTarget = false;

    if (hoverState) {
      const previousId = this.getHoverId(hoverState);
      const nextId = this.getHoverId(ci);
      isSameHoverTarget = Boolean(
        previousId === nextId && ci && hoverState.map === ci.map,
      );

      if (!isSameHoverTarget) {
        setHover(hoverState, false, this.render);
        delete (tool as unknown as { ci?: HoverTarget }).ci;
      }
    }

    if (ci && !isSameHoverTarget && setHover(ci, true, this.render)) {
      (tool as unknown as { ci: HoverTarget }).ci = ci;
    }

    if (!ci) {
      setFunctionalGroupsTooltip({
        editor: this,
        isShow: false,
      });
      return;
    }

    if (event) {
      setFunctionalGroupsTooltip({
        editor: this,
        event,
        isShow: true,
      });
    }
  }

  private getHoverId(target: HoverTarget | null | undefined) {
    return target && 'id' in target ? target.id : undefined;
  }

  update(action: Action | true, shouldIgnoreHistory?: boolean) {
    setFunctionalGroupsTooltip({
      editor: this,
      isShow: false,
    });
    if (!shouldIgnoreHistory) {
      this.render.ctab.needRecalculateVisibleAtomsAndBonds = true;
    }
    if (action === true) {
      this.render.update(true, null); // force
    } else {
      if (!shouldIgnoreHistory && !action.isDummy(this.render.ctab)) {
        this.addHistoryAction(action);
      }
      this.render.update(false, null);
    }
  }

  addHistoryAction(action: Action) {
    this.historyStack.splice(this.historyPtr, HISTORY_SIZE + 1, action);
    if (this.historyStack.length > HISTORY_SIZE) {
      this.historyStack.shift();
    }
    this.historyPtr = this.historyStack.length;
    this.event.change.dispatch(action);
    ketcherProvider.getKetcher(this.ketcherId).changeEvent.dispatch(action);
  }

  historySize(): { readonly undo: number; readonly redo: number } {
    return {
      undo: this.historyPtr,
      redo: this.historyStack.length - this.historyPtr,
    };
  }

  undo() {
    KetcherLogger.log(
      'Editor.undo(), start, ',
      this.historyPtr,
      this.historyStack,
    );

    const ketcherChangeEvent = ketcherProvider.getKetcher(
      this.ketcherId,
    ).changeEvent;
    if (this.historyPtr === 0) {
      throw new Error('Undo stack is empty');
    }
    if (this._tool?.cancel) {
      this._tool.cancel();
    }

    this.selection(null);

    this.historyPtr--;
    const stack = this.historyStack[this.historyPtr];
    const action = stack.perform(this.render.ctab);

    this.historyStack[this.historyPtr] = action;

    if (this._tool instanceof toolsMap.paste) {
      this.event.change.dispatch(); // TODO: stoppable here. This has to be removed, however some implicit subscription to change event exists somewhere in the app and removing it leads to unexpected behavior, investigate further
      ketcherChangeEvent.dispatch();
    } else {
      this.event.change.dispatch(action); // TODO: stoppable here. This has to be removed, however some implicit subscription to change event exists somewhere in the app and removing it leads to unexpected behavior, investigate further
      ketcherChangeEvent.dispatch(action);
    }

    this.render.ctab.needRecalculateVisibleAtomsAndBonds = true;
    this.render.update();

    KetcherLogger.log('Editor.undo(), end');
  }

  redo() {
    KetcherLogger.log(
      'Editor.redo(), start, ',
      this.historyPtr,
      this.historyStack,
    );

    const ketcherChangeEvent = ketcherProvider.getKetcher(
      this.ketcherId,
    ).changeEvent;
    if (this.historyPtr === this.historyStack.length) {
      throw new Error('Redo stack is empty');
    }

    if (this._tool?.cancel) {
      this._tool.cancel();
    }

    this.selection(null);

    const stack = this.historyStack[this.historyPtr];
    let action: Action | undefined;
    try {
      action = stack.perform(this.render.ctab);
      this.historyStack[this.historyPtr] = action;
    } finally {
      this.historyPtr++;
    }

    if (this._tool instanceof toolsMap.paste) {
      this.event.change.dispatch(); // TODO: stoppable here. This has to be removed, however some implicit subscription to change event exists somewhere in the app and removing it leads to unexpected behavior, investigate further
      ketcherChangeEvent.dispatch();
    } else {
      this.event.change.dispatch(action); // TODO: stoppable here. This has to be removed, however some implicit subscription to change event exists somewhere in the app and removing it leads to unexpected behavior, investigate further
      ketcherChangeEvent.dispatch(action);
    }

    this.render.ctab.needRecalculateVisibleAtomsAndBonds = true;
    this.render.update();

    KetcherLogger.log('Editor.redo(), end');
  }

  public clearHistory() {
    this.historyStack = [];
    this.historyPtr = 0;
  }

  subscribe<T = unknown>(
    eventName: string,
    handler: (data?: T) => void,
  ): EditorSubscriber<T> {
    const subscriber: EditorSubscriber<T> = {
      handler,
    };

    switch (eventName) {
      case 'change': {
        const subscribeFuncWrapper = (action: unknown) => {
          customOnChangeHandler(action, handler);
        };
        subscriber.handler = subscribeFuncWrapper;
        ketcherProvider
          .getKetcher(this.ketcherId)
          .changeEvent.add(subscribeFuncWrapper);
        break;
      }

      case 'libraryUpdate': {
        ketcherProvider
          .getKetcher(this.ketcherId)
          .libraryUpdateEvent.add(handler);
        break;
      }

      default: {
        this.event[eventName].add(handler);
      }
    }

    return subscriber;
  }

  unsubscribe<T = unknown>(
    eventName: string,
    subscriber: EditorSubscriber<T>,
  ): void {
    switch (eventName) {
      case 'change': {
        ketcherProvider
          .getKetcher(this.ketcherId)
          .changeEvent.remove(subscriber.handler as (action?: unknown) => void);
        break;
      }

      case 'libraryUpdate': {
        ketcherProvider
          .getKetcher(this.ketcherId)
          .libraryUpdateEvent.remove(
            subscriber.handler as (action?: unknown) => void,
          );
        break;
      }

      default: {
        this.event[eventName].remove(
          subscriber.handler as (action?: unknown) => void,
        );
      }
    }
  }

  findItem(
    event: Event | MouseEvent | { clientX: number; clientY: number },
    maps: Array<string> | null,
    skip: SkipItem | null = null,
  ) {
    const pos = CoordinateTransformation.pageToModel(
      event as MouseEvent | { clientX: number; clientY: number },
      this.render,
    );

    return closest.item(this.render.ctab, pos, maps, skip, this.render.options);
  }

  findMerge(srcItems: SelectedItems, maps: string[] | undefined) {
    return closest.merge(this.render.ctab, srcItems, this.render.options, maps);
  }

  explicitSelected(shouldAutoSelectBonds = true) {
    const selection = this.selection() ?? {};
    const res = structObjects.reduce((acc, key) => {
      const selectedItems = selection[key];
      acc[key] = selectedItems ? [...selectedItems] : [];
      return acc;
    }, {} as Selection);

    const struct = this.render.ctab.molecule;

    // "auto-select" the atoms for the bonds in selection
    if (res.bonds) {
      res.bonds.forEach((bid) => {
        const bond = struct.bonds.get(bid);
        if (bond) {
          [bond.begin, bond.end].forEach((endpointId) => {
            if (struct.attachmentGroups.has(endpointId)) {
              res.attachmentGroups = res.attachmentGroups ?? [];
              if (!res.attachmentGroups.includes(endpointId)) {
                res.attachmentGroups.push(endpointId);
              }
              res.atoms = res.atoms ?? [];
              const selectedAtoms = res.atoms;
              struct.attachmentGroups
                .get(endpointId)
                ?.atomIds.forEach((atomId) => {
                  if (!selectedAtoms.includes(atomId)) {
                    selectedAtoms.push(atomId);
                  }
                });
            } else {
              res.atoms = res.atoms ?? [];
              if (!res.atoms.includes(endpointId)) {
                res.atoms.push(endpointId);
              }
            }
          });
        }
      });
    }

    // "auto-select" the bonds with both atoms selected
    if (shouldAutoSelectBonds && res.atoms && res.bonds) {
      struct.bonds.forEach((bond, bid) => {
        if (
          res.bonds &&
          res.atoms &&
          !res.bonds.includes(bid) &&
          (struct.attachmentGroups.has(bond.begin)
            ? res.attachmentGroups?.includes(bond.begin)
            : res.atoms.includes(bond.begin)) &&
          (struct.attachmentGroups.has(bond.end)
            ? res.attachmentGroups?.includes(bond.end)
            : res.atoms.includes(bond.end))
        ) {
          res.bonds.push(bid);
        }
      });
    }

    return res;
  }

  structSelected(
    existingSelection?: Selection,
    atomIdMap?: Map<number, number>,
    bondIdMap?: Map<number, number>,
  ): Struct {
    const struct = this.render.ctab.molecule;
    const selection = existingSelection ?? this.explicitSelected();
    const dst = struct.clone(
      new Pile(selection.atoms),
      new Pile(selection.bonds),
      true,
      atomIdMap,
      new Pile(selection.simpleObjects),
      new Pile(selection.texts),
      null,
      new Pile(selection.images),
      new Pile(selection[MULTITAIL_ARROW_KEY]),
      bondIdMap,
      false,
      new Pile(selection.attachmentGroups),
    );

    // Copy by its own as Struct.clone doesn't support
    // arrows/pluses id sets
    struct.rxnArrows.forEach((item, id) => {
      if ((selection.rxnArrows ?? []).includes(id))
        dst.rxnArrows.add(item.clone());
    });
    struct.rxnPluses.forEach((item, id) => {
      if ((selection.rxnPluses ?? []).includes(id))
        dst.rxnPluses.add(item.clone());
    });

    dst.isReaction = struct.isReaction && struct.isRxn();

    return dst;
  }

  alignDescriptors() {
    this.selection(null);
    const action = fromDescriptorsAlign(this.render.ctab);
    this.update(action);
    this.render.update(true);
  }

  setMacromoleculeConvertionError(errorMessage: string) {
    this.macromoleculeConvertionError = errorMessage;
  }

  clearMacromoleculeConvertionError() {
    this.macromoleculeConvertionError = null;
  }

  focusCliparea() {
    const cliparea: HTMLElement | null = document.querySelector('.cliparea');
    cliparea?.focus();
  }
}

/**
Main button pressed, usually the left button or the un-initialized state
See: https://developer.mozilla.org/en-US/docs/Web/API/MouseEvent/button
*/
function isMouseMainButtonPressed(event: MouseEvent) {
  return event.button === 0;
}

function resetSelectionOnCanvasClick(
  editor: Editor,
  eventName: string,
  clientArea: HTMLElement,
  event: Event,
) {
  if (
    eventName === 'mouseup' &&
    editor.selection() &&
    clientArea.contains(event.target as Node | null)
  ) {
    editor.selection(null);
  }
}

function updateLastCursorPosition(editor: Editor, event: Event) {
  const events = ['mousemove', 'click', 'mousedown', 'mouseup', 'mouseover'];
  if (!events.includes(event.type) || !(event instanceof MouseEvent)) {
    return;
  }

  const clientAreaBoundingBox =
    editor.render.clientArea.getBoundingClientRect();

  editor.lastCursorPosition = {
    x: event.clientX - clientAreaBoundingBox.x,
    y: event.clientY - clientAreaBoundingBox.y,
  };
}

function isContextMenuClosed(contextMenu: ContextMenuInfo) {
  return !Object.values(contextMenu).some(Boolean);
}

function useToolIfNeeded(
  editor: Editor,
  eventHandlerName: ToolEventHandlerName,
  clientArea: HTMLElement,
  event: Event,
) {
  const editorTool = editor.tool();
  if (!editorTool) {
    return false;
  }

  editor.lastEvent = event;
  const conditions = [
    // Reflect.has on purpose: tool event handlers are class methods on the
    // prototype, so Object.hasOwn would miss them.
    Reflect.has(editorTool, eventHandlerName),
    clientArea.contains(event.target as Node | null) ||
      editorTool.isSelectionRunning?.(),
    isContextMenuClosed(editor.contextMenu),
  ];

  if (conditions.every(Boolean)) {
    editorTool[eventHandlerName]?.(event);
    return true;
  }

  return false;
}

function domEventSetup(editor: Editor, clientArea: HTMLElement) {
  // TODO: addEventListener('resize', ...);
  const trackedDomEvents: {
    target: Node;
    eventName: string;
    toolEventHandler: ToolEventHandlerName;
  }[] = [
    {
      target: clientArea,
      eventName: 'click',
      toolEventHandler: 'click',
    },
    {
      target: clientArea,
      eventName: 'dblclick',
      toolEventHandler: 'dblclick',
    },
    {
      target: clientArea,
      eventName: 'mousedown',
      toolEventHandler: 'mousedown',
    },
    {
      target: document,
      eventName: 'mousemove',
      toolEventHandler: 'mousemove',
    },
    {
      target: document,
      eventName: 'mouseup',
      toolEventHandler: 'mouseup',
    },
    {
      target: document,
      eventName: 'mouseleave',
      toolEventHandler: 'mouseleave',
    },
    {
      target: clientArea,
      eventName: 'mouseleave',
      toolEventHandler: 'mouseLeaveClientArea',
    },
    {
      target: clientArea,
      eventName: 'mouseover',
      toolEventHandler: 'mouseover',
    },
  ];

  trackedDomEvents.forEach(({ target, eventName, toolEventHandler }) => {
    editor.event[eventName] = new DOMSubscription();
    const subs = editor.event[eventName];

    target.addEventListener(eventName, (...args) => {
      if (globalThis.isPolymerEditorTurnedOn) return;
      subs.dispatch(...args);
    });

    subs.add((event) => {
      updateLastCursorPosition(editor, event);

      if (
        !['mouseup', 'mousedown', 'click', 'dbclick'].includes(event.type) ||
        isMouseMainButtonPressed(event)
      ) {
        if (eventName === 'mousemove') {
          const itemUnderCursor = editor.findItem(event, [
            'atoms',
            'bonds',
            'sgroups',
          ]);
          if (!itemUnderCursor) {
            editor.hover(null);
          }
        }

        const isScrollClick =
          eventName !== 'mouseup' &&
          eventName !== 'mouseleave' &&
          (!event.target || event.target.nodeName === 'DIV');

        if (isScrollClick) {
          // click on scroll
          editor.hover(null);
        } else {
          const isToolUsed = useToolIfNeeded(
            editor,
            toolEventHandler,
            clientArea,
            event,
          );
          if (!isToolUsed) {
            resetSelectionOnCanvasClick(editor, eventName, clientArea, event);
          }
        }
      }

      return true;
    }, -1);
  });
}

export { Editor };
export default Editor;

type HoverableReObject = {
  item?: { type: string };
  makeHoverPlate?: (render: Render) => { node?: Element } | undefined;
  setHover(
    isVisible: boolean,
    render: Render,
    shouldDrawOutline?: boolean,
  ): void;
};

function getReStructMap(
  render: Render,
  map: string,
): Map<number, HoverableReObject> {
  return (
    render.ctab as unknown as Record<string, Map<number, HoverableReObject>>
  )[map];
}

function setHover(ci: HoverTarget, isVisible: boolean, render: Render) {
  if (!highlightTargets.includes(ci.map)) {
    return false;
  }

  let item: HoverableReObject | null = null;

  if (ci.map === 'merge') {
    const mergeCi = ci as {
      id: string;
      map: 'merge';
      items: Record<string, number[]>;
    };
    Object.keys(mergeCi.items).forEach((mp) => {
      mergeCi.items[mp].forEach((dstId) => {
        item = getReStructMap(render, mp).get(dstId) ?? null;

        if (item) {
          item.setHover(isVisible, render, false);
        }
      });
    });

    if (isVisible) {
      const hoveredRenderers = Object.keys(mergeCi.items).flatMap((mp) => {
        return mergeCi.items[mp].flatMap((dstId) => {
          return getReStructMap(render, mp).get(dstId);
        });
      });

      const hoversToCombine = hoveredRenderers
        .map((r) => r?.makeHoverPlate?.(render))
        .filter(Boolean);

      paperjs.setup(document.createElement('canvas')); // Paper.js works on an offscreen canvas

      // Generate Paper.js paths from all SVG elements
      let combinedPath: InstanceType<typeof paperjs.PathItem> | null = null;
      const options = render.options;
      const hoverVisel = new Visel('mergedHover');
      const elements: SVGElement[] = [];

      hoversToCombine.forEach((item) => {
        if (!(item?.node instanceof SVGElement)) {
          return;
        }

        elements.push(item.node);
        item.node.remove();
      });

      for (const element of elements) {
        const paperPath = paperPathFromSVGElement(element);

        if (!paperPath) {
          continue;
        }

        if (!paperPath.closed) {
          paperPath.closePath();
        }

        combinedPath = combinedPath ? combinedPath.unite(paperPath) : paperPath;
      }

      if (!combinedPath) {
        // The individual renderers are already hovered; keep the target tracked
        // so a later hover change can clear them even without a combined outline.
        return true;
      }

      const combinedPathD = combinedPath.pathData;

      render.ctab.addReObjectPath(
        LayerMap.hovering,
        hoverVisel,
        render.paper.path(combinedPathD).attr({
          stroke: options.hoverStyle.stroke,
          'stroke-width': options.hoverStyle['stroke-width'],
        }),
      );

      render.combinedHover = hoverVisel;
    } else {
      render.combinedHover?.paths.forEach((path) => {
        path.remove();
      });

      render.combinedHover = null;
    }

    return true;
  }

  const targetCi = ci as { id: number; map: string };
  if (targetCi.map === 'functionalGroups') targetCi.map = 'sgroups'; // TODO: Refactor object

  item = getReStructMap(render, targetCi.map).get(targetCi.id) ?? null;
  if (!item) {
    return true; // TODO: fix, attempt to highlight a deleted item
  }

  if (
    (targetCi.map === 'sgroups' && item.item?.type === 'DAT') ||
    targetCi.map === 'sgroupData'
  ) {
    // set highlight for both the group and the data item
    const item1 = render.ctab.sgroups.get(targetCi.id);
    if (item1) {
      item1.setHover(isVisible, render);
    }

    const item2 = render.ctab.sgroupData.get(targetCi.id);
    if (item2) {
      item2.setHover(isVisible, render);
    }
  } else {
    item.setHover(isVisible, render);
  }

  if (
    isVisible &&
    (targetCi.map === 'sgroups' || targetCi.map === 'sgroupData')
  ) {
    notifyRenderComplete();
  }

  return true;
}
