import { provideEditorInstance } from 'application/editor/editorSingleton';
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

import { HydrogenBond, PolymerBond, BaseMonomer, Vec2 } from 'domain/entities';
import { getAllConnectedMonomersRecursively } from 'domain/helpers/monomers';
import type { CoreEditor } from 'application/editor/Editor';
import { EditorHistory } from 'application/editor/EditorHistory';
import { SettingsManager } from 'utilities';
import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import { Command } from 'domain/entities/Command';
import type { BaseTool } from 'application/editor/tools/Tool';
import { Coordinates } from 'application/editor/shared/coordinates';
import { BaseSequenceItemRenderer } from 'application/render/renderers/sequence/BaseSequenceItemRenderer';
import type { DrawingEntity } from 'domain/entities/DrawingEntity';
import { Nucleoside } from 'domain/entities/Nucleoside';
import { Nucleotide } from 'domain/entities/Nucleotide';
import { isMacOs } from 'react-device-detect';
import { SequenceRenderer } from 'application/render';
import type { FlexModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/FlexModePolymerBondRenderer';
import type { SnakeModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/SnakeModePolymerBondRenderer';
import type { MonomersAlignment } from 'application/editor/tools/types';
import { vectorUtils } from 'application/editor/shared/vectorUtils';
import {
  HalfMonomerSize,
  MonomerSize,
  StandardBondLength,
} from 'domain/constants';
import { getStructureBbox } from 'domain/entities/structureBbox';
import { RotationView } from 'application/render/renderers/TransientView/RotationView';
import {
  type ResizeHandleMouseDownPayload,
  ResizeHandlesView,
} from 'application/render/renderers/TransientView/ResizeHandlesView';
import { Atom } from 'domain/entities/CoreAtom';
import { SimpleObject } from 'domain/entities/CoreSimpleObject';
import { Image } from 'domain/entities/CoreImage';
import { TextRenderer } from 'application/render/renderers/TextRenderer';
import { editTextInEditor } from 'application/editor/tools/Text';
import type {
  ResizableEntity,
  ResizeHandle,
} from 'domain/entities/ResizableEntity';

type EmptySnapResult = {
  snapPosition: null;
  connectionLength: number;
};

type SnapResult = {
  snapPosition: Vec2;
  showAngleSnapping: boolean;
  connectedMonomer: BaseMonomer;
  bond: PolymerBond | HydrogenBond;
  showBondLengthSnapping: boolean;
  showDistanceSnapping: boolean;
  showGroupCenterSnapping: boolean;
  alignment: MonomersAlignment | undefined;
  alignedMonomers: BaseMonomer[] | undefined;
  connectionLength: number;
};

type GroupCenterSnapResult = {
  snapPosition: Vec2;
  isVertical: boolean;
  absoluteSnapPosition: Vec2;
  monomerPair: [BaseMonomer, BaseMonomer];
  connectionLength: number;
  showGroupCenterSnapping: true;
};

function isGroupCenterSnapResult(
  result: SnapResult | EmptySnapResult | GroupCenterSnapResult,
): result is GroupCenterSnapResult {
  return (result as GroupCenterSnapResult).showGroupCenterSnapping;
}

abstract class SelectBase implements BaseTool {
  readonly name = 'select-tool';
  protected mousePositionAfterMove = new Vec2(0, 0, 0);
  protected mousePositionBeforeMove = new Vec2(0, 0, 0);
  protected selectionStartCanvasPosition = new Vec2(0, 0, 0);
  protected previousSelectedEntities: [number, DrawingEntity][] = [];
  private readonly canvasResizeObserver?: ResizeObserver;
  private firstMonomerPositionBeforeMove: Vec2 | undefined;
  public mode:
    | 'moving'
    | 'selecting'
    | 'standby'
    | 'rotating'
    | 'rotating-center'
    | 'resizing' = 'standby';
  private resizeContext?: {
    entity: ResizableEntity;
    handle: ResizeHandle;
    startPosition: [Vec2, Vec2];
  };
  /**
  Controls whether auto-scroll is active during a selection drag.
  Override to `false` in subclasses that should not auto-scroll
  (e.g. SelectLasso, where the lasso shape would distort on scroll).
  */
  protected readonly autoScrollEnabled: boolean = true;

  protected rotationStartAngle = 0;
  protected rotationCenter: Vec2 | undefined;
  protected currentRotationAngle = 0;
  protected static readonly ROTATION_SNAP_ANGLE_DEFAULT = 15; // Default 15 degrees
  protected static readonly ROTATION_ANGLE_EPSILON = 0.001; // Threshold for angle comparison
  protected rotationStartPositions = new Map<number, Vec2>();
  protected userRotationCenter: Vec2 | undefined;
  private readonly rotationHandleUnsubscribe?: () => void;
  private readonly rotationCenterUnsubscribe?: () => void;
  private readonly resizeHandleUnsubscribe?: () => void;
  private readonly selectEntitiesHandler = () => {
    this.updateRotationView();
    this.updateResizeHandlesView();
  };

  private readonly modelChangeHandler = () => {
    this.updateResizeHandlesView();
  };
  private static readonly AUTO_SCROLL_EDGE_THRESHOLD = 15; // pixels from edge to trigger auto-scroll
  private static readonly AUTO_SCROLL_SPEED = 5; // pixels to scroll per frame
  private autoScrollRequestAnimationFrameID: number | null = null;
  private autoScrollDelta: Vec2 = new Vec2(0, 0);

  /**
  Reads renderer data from d3-bound event targets (`target.__data__`).
  Returns undefined when an event target has no renderer payload.
  */
  private static getRendererFromEvent<T>(event: MouseEvent): T | undefined {
    return (event.target as { __data__?: T } | null)?.__data__;
  }

  constructor(protected readonly editor: CoreEditor) {
    this.destroy();
    this.rotationHandleUnsubscribe = RotationView.subscribeRotationHandle(
      (payload) => {
        if (provideEditorInstance().isSequenceAnyEditMode) return;
        if (this.mode === 'rotating') return;
        this.startRotation(payload.event);
      },
    );
    this.rotationCenterUnsubscribe = RotationView.subscribeRotationCenter(
      (payload) => {
        if (provideEditorInstance().isSequenceAnyEditMode) return;
        this.startRotationCenterDrag(payload.event);
      },
    );
    this.resizeHandleUnsubscribe = ResizeHandlesView.subscribeMouseDown(
      (payload) => this.onMouseDownResizeHandle(payload),
    );
    this.editor.events.selectEntities.add(this.selectEntitiesHandler);
    this.editor.events.modelChange.add(this.modelChangeHandler);
    this.updateResizeHandlesView();
  }

  // TODO: This type is only to resolve the TS error below. Ideally restructure the if-else order so it won't be called for sequence item at all
  private startMoveIfNeeded(
    renderer: BaseRenderer | (BaseRenderer & BaseSequenceItemRenderer),
  ) {
    let shouldStartMove;
    shouldStartMove =
      this.editor.mode.modeName === 'sequence-layout-mode'
        ? !(renderer instanceof BaseSequenceItemRenderer)
        : true;
    if (shouldStartMove) this.mode = 'moving';
  }

  mousedown(event: MouseEvent) {
    if (provideEditorInstance().isSequenceAnyEditMode) return;

    this.mousePositionAfterMove = this.editor.lastCursorPositionOfCanvas;
    this.mousePositionBeforeMove = this.editor.lastCursorPositionOfCanvas;
    this.selectionStartCanvasPosition = Coordinates.viewToCanvas(
      this.editor.lastCursorPosition,
    );

    if (event.target === this.editor.canvas) {
      if (!event.shiftKey) {
        const modelChanges = new Command();
        modelChanges.merge(
          this.editor.drawingEntitiesManager.unselectAllDrawingEntities(),
        );
        SequenceRenderer.unselectEmptyAndBackboneSequenceNodes();
        this.editor.renderersContainer.update(modelChanges);
      }
      this.onSelectionStart();
    } else {
      const renderer = event.target?.__data__;

      if (!renderer || !(renderer instanceof BaseRenderer)) {
        const modelChanges = new Command();
        modelChanges.merge(
          this.editor.drawingEntitiesManager.unselectAllDrawingEntities(),
        );
        SequenceRenderer.unselectEmptyAndBackboneSequenceNodes();
        this.editor.renderersContainer.update(modelChanges);
        return;
      }

      const isModKeyPressed = isMacOs ? event.metaKey : event.ctrlKey;
      this.mousedownEntity(
        renderer,
        event.shiftKey,
        isModKeyPressed,
        event.altKey,
      );
    }
  }

  private getCanvasBbox(bbox: {
    left: number;
    top: number;
    width: number;
    height: number;
  }) {
    const topLeft = Coordinates.modelToCanvas(new Vec2(bbox.left, bbox.top));
    const bottomRight = Coordinates.modelToCanvas(
      new Vec2(bbox.left + bbox.width, bbox.top + bbox.height),
    );

    return {
      left: topLeft.x,
      top: topLeft.y,
      width: bottomRight.x - topLeft.x,
      height: bottomRight.y - topLeft.y,
    };
  }

  private buildRotationViewParams(
    center: Vec2,
    bbox: {
      left: number;
      top: number;
      width: number;
      height: number;
    },
    startAngle?: number,
  ) {
    return {
      center: Coordinates.modelToCanvas(center),
      boundingBox: this.getCanvasBbox(bbox),
      cursor: this.editor.lastCursorPosition,
      startAngle,
    };
  }

  protected startRotation(event: MouseEvent | PointerEvent) {
    event.stopPropagation();
    event.preventDefault();

    this.mode = 'rotating';
    this.rotationCenter =
      this.userRotationCenter ??
      this.editor.drawingEntitiesManager.getSelectedEntitiesCenter() ??
      undefined;

    if (!this.rotationCenter) {
      this.mode = 'standby';
      this.rotationStartPositions.clear();
      return;
    }

    this.rotationStartPositions = new Map(
      this.editor.drawingEntitiesManager.selectedEntitiesArr.map((entity) => [
        entity.id,
        new Vec2(entity.position),
      ]),
    );

    const canvasCenter = Coordinates.modelToCanvas(this.rotationCenter);
    const cursorPos = this.editor.lastCursorPositionOfCanvas;
    this.rotationStartAngle = Math.atan2(
      cursorPos.y - canvasCenter.y,
      cursorPos.x - canvasCenter.x,
    );
    this.currentRotationAngle = 0;

    const bbox =
      this.editor.drawingEntitiesManager.getSelectedEntitiesBoundingBox();
    if (!bbox) {
      return;
    }

    const viewParams = this.buildRotationViewParams(
      this.rotationCenter,
      bbox,
      this.rotationStartAngle,
    );
    this.editor.transientDrawingView.showRotation({
      ...viewParams,
      rotationAngle: 0,
      isRotating: true,
    });
    this.editor.transientDrawingView.update();
  }

  protected startRotationCenterDrag(event: MouseEvent | PointerEvent) {
    event.stopPropagation();
    event.preventDefault();

    if (
      this.editor.drawingEntitiesManager.externalConnectionsToSelection.length >
      0
    ) {
      return;
    }

    this.mode = 'rotating-center';
    const cursorCanvas = Coordinates.viewToCanvas(
      this.editor.lastCursorPosition,
    );
    this.userRotationCenter = Coordinates.canvasToModel(cursorCanvas);
    this.updateRotationView();
  }

  protected mousedownEntity(
    renderer: BaseRenderer,
    isShiftKeyPressed = false,
    isModKeyPressed = false,
    isAltKeyPressed = false,
  ): void {
    const modelChanges = new Command();
    const drawingEntitiesToSelect: DrawingEntity[] = [];
    if (renderer instanceof BaseSequenceItemRenderer) {
      drawingEntitiesToSelect.push(...renderer.twoStrandedMonomers);
    } else {
      drawingEntitiesToSelect.push(renderer.drawingEntity);
    }

    const isSequenceItem = renderer instanceof BaseSequenceItemRenderer;
    const isChainSelectionModKey = isModKeyPressed && isSequenceItem;

    if (!isShiftKeyPressed && !isChainSelectionModKey && !isAltKeyPressed) {
      this.startMoveIfNeeded(renderer);
      if (!isSequenceItem && renderer.drawingEntity.selected) {
        return;
      }
      modelChanges.merge(
        this.editor.drawingEntitiesManager.unselectAllDrawingEntities(),
      );
      SequenceRenderer.unselectEmptyAndBackboneSequenceNodes();
      const { command: selectModelChanges } =
        this.editor.drawingEntitiesManager.getAllSelectedEntitiesForEntities(
          drawingEntitiesToSelect,
        );
      modelChanges.merge(selectModelChanges);
    } else if (isShiftKeyPressed) {
      if (renderer.drawingEntity.selected) {
        return;
      }
      const drawingEntities: DrawingEntity[] = [
        ...this.editor.drawingEntitiesManager.selectedEntitiesArr,
        ...drawingEntitiesToSelect,
      ];
      const { command: selectModelChanges } =
        this.editor.drawingEntitiesManager.getAllSelectedEntitiesForEntities(
          drawingEntities,
        );
      modelChanges.merge(selectModelChanges);
    } else if (isChainSelectionModKey) {
      let drawingEntities: DrawingEntity[] = renderer.currentChain.nodes
        .map((node) => {
          return node instanceof Nucleoside || node instanceof Nucleotide
            ? node.monomers
            : node.monomer;
        })
        .flat();
      drawingEntities.forEach((entity) => entity.turnOnSelection());
      const bondsInsideCurrentChain = renderer.currentChain.bonds.filter(
        (bond) => bond.firstMonomer.selected && bond.secondMonomer?.selected,
      );
      drawingEntities = [...drawingEntities, ...bondsInsideCurrentChain];
      modelChanges.merge(
        this.editor.drawingEntitiesManager.selectDrawingEntities(
          drawingEntities,
        ),
      );
    } else if (
      isAltKeyPressed &&
      this.editor.mode.modeName !== 'sequence-layout-mode' &&
      renderer.drawingEntity instanceof BaseMonomer
    ) {
      // Alt + drag on a monomer in Flex/Snake mode selects and moves
      // the whole chain it belongs to (#4451). Sequence mode keeps its own
      // Ctrl/Cmd-based gesture above, untouched.
      this.startMoveIfNeeded(renderer);
      const connectedMonomers = getAllConnectedMonomersRecursively(
        renderer.drawingEntity,
      );
      connectedMonomers.forEach((connectedMonomer) =>
        connectedMonomer.turnOnSelection(),
      );
      // A bond's `firstMonomer` is fixed at construction, so checking it here
      // (rather than just `.selected` on both ends) naturally visits each
      // intra-chain bond exactly once instead of twice.
      const bondsInsideChain = connectedMonomers.flatMap((connectedMonomer) =>
        connectedMonomer.bonds.filter(
          (bond): bond is PolymerBond | HydrogenBond =>
            (bond instanceof PolymerBond || bond instanceof HydrogenBond) &&
            bond.firstMonomer === connectedMonomer &&
            Boolean(bond.secondMonomer?.selected),
        ),
      );
      modelChanges.merge(
        this.editor.drawingEntitiesManager.selectDrawingEntities([
          ...connectedMonomers,
          ...bondsInsideChain,
        ]),
      );
    }

    modelChanges.merge(
      this.editor.drawingEntitiesManager.hideAllMonomersHoverAndAttachmentPoints(),
    );

    this.editor.renderersContainer.update(modelChanges);
  }

  protected onSelectionStart() {
    this.mode = 'selecting';
    this.createSelectionView();
  }

  public isSelectionRunning() {
    return this.mode === 'selecting' || this.mode === 'resizing';
  }

  protected abstract createSelectionView(): void;

  protected abstract updateSelectionViewParams(): void;

  protected abstract onSelectionMove(isShiftPressed: boolean): void;

  static calculateAngleSnap(
    monomerPositionPlusCursorDelta: Vec2,
    connectedPosition: Vec2,
    snapAngle: number,
    snappedDistance?: number,
  ) {
    const angle = vectorUtils.calcAngle(
      monomerPositionPlusCursorDelta,
      connectedPosition,
    );
    const angleInDegrees = ((angle * 180) / Math.PI + 360) % 360;
    const snapRest = Math.abs(angleInDegrees % snapAngle);
    const leftBorder = snapAngle / 3;
    const rightBorder = (2 * snapAngle) / 3;
    let snappedAngle: number | null = null;

    if (snapRest < leftBorder) {
      snappedAngle = angleInDegrees - snapRest;
    } else if (snapRest > rightBorder) {
      snappedAngle = angleInDegrees + snapAngle - snapRest;
    }

    if (snappedAngle === null) {
      return { angleSnapPosition: null };
    }

    const snappedAngleRad = (snappedAngle * Math.PI) / 180;
    const distance =
      snappedDistance ??
      Vec2.diff(monomerPositionPlusCursorDelta, connectedPosition).length();
    const angleSnapPosition = new Vec2(
      connectedPosition.x - distance * Math.cos(snappedAngleRad),
      connectedPosition.y - distance * Math.sin(snappedAngleRad),
    );
    const isAngleSnapped =
      Vec2.diff(monomerPositionPlusCursorDelta, angleSnapPosition).length() <
      HalfMonomerSize;

    if (!isAngleSnapped) {
      return {
        angleSnapPosition: null,
      };
    }

    return {
      angleSnapPosition,
      snappedAngleRad,
    };
  }

  static calculateBondLengthSnap(
    cursorPosition: Vec2,
    connectedPosition: Vec2,
    snappedAngle: number | undefined,
  ) {
    const currentDistance = Vec2.diff(
      cursorPosition,
      connectedPosition,
    ).length();
    const isBondLengthSnapped =
      Math.abs(currentDistance - StandardBondLength) < HalfMonomerSize;

    if (!isBondLengthSnapped) {
      return { bondLengthSnapPosition: null };
    }

    const editor = provideEditorInstance();
    let angle: number;
    if (editor.mode.modeName === 'snake-layout-mode') {
      let rawAngle = vectorUtils.calcAngle(cursorPosition, connectedPosition);
      rawAngle = ((rawAngle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const step = Math.PI / 2;
      angle = Math.round(rawAngle / step) * step;
    } else {
      angle =
        snappedAngle ??
        vectorUtils.calcAngle(cursorPosition, connectedPosition);
    }

    const bondLengthSnapPosition = new Vec2(
      connectedPosition.x + StandardBondLength * -Math.cos(angle),
      connectedPosition.y + StandardBondLength * -Math.sin(angle),
    );
    return { bondLengthSnapPosition };
  }

  static needApplyGroupCenterSnapForOneAxis(
    pointToCheck: number,
    snappingPoint: number,
    threshold: number,
    pointToCheckOnAnotherAxis: number,
    snappingPointOnAnotherAxis: number,
    thresholdOnAnotherAxis: number,
  ): boolean {
    return (
      pointToCheck < snappingPoint + threshold &&
      pointToCheck > snappingPoint - threshold &&
      pointToCheckOnAnotherAxis <
        snappingPointOnAnotherAxis + thresholdOnAnotherAxis &&
      pointToCheckOnAnotherAxis >
        snappingPointOnAnotherAxis - thresholdOnAnotherAxis
    );
  }

  static calculateGroupCenterSnapPosition(
    selectedEntities: BaseMonomer[],
    connectedMonomers: BaseMonomer[],
    movementDelta: Vec2,
  ) {
    const results: GroupCenterSnapResult[] = [];
    const selectedEntitiesBbox = getStructureBbox(selectedEntities);
    const selectedEntitiesCenter = new Vec2(
      selectedEntitiesBbox.left + selectedEntitiesBbox.width / 2,
      selectedEntitiesBbox.top + selectedEntitiesBbox.height / 2,
    );
    const selectedEntitiesCenterWithMovementDelta =
      selectedEntitiesCenter.add(movementDelta);

    for (let i = 0; i < connectedMonomers.length; i++) {
      for (let j = i + 1; j < connectedMonomers.length; j++) {
        const monomerA = connectedMonomers[i];
        const monomerB = connectedMonomers[j];
        const pairBbox = getStructureBbox([monomerA, monomerB]);
        const pairCenter = new Vec2(
          pairBbox.left + pairBbox.width / 2,
          pairBbox.top + pairBbox.height / 2,
        );

        if (
          this.needApplyGroupCenterSnapForOneAxis(
            selectedEntitiesCenterWithMovementDelta.x,
            pairCenter.x,
            HalfMonomerSize,
            selectedEntitiesCenterWithMovementDelta.y,
            pairCenter.y,
            HalfMonomerSize * 2,
          )
        ) {
          results.push({
            snapPosition: Vec2.diff(pairCenter, selectedEntitiesCenter),
            isVertical: false,
            absoluteSnapPosition: pairCenter,
            monomerPair: [monomerA, monomerB],
            // connectionLength: 0 is set to prioritize this type of snapping over others to prevent jumps
            connectionLength: 0,
            showGroupCenterSnapping: true,
          });
        } else if (
          this.needApplyGroupCenterSnapForOneAxis(
            selectedEntitiesCenterWithMovementDelta.y,
            pairCenter.y,
            HalfMonomerSize,
            selectedEntitiesCenterWithMovementDelta.x,
            pairCenter.x,
            HalfMonomerSize * 2,
          )
        ) {
          results.push({
            snapPosition: Vec2.diff(pairCenter, selectedEntitiesCenter),
            isVertical: true,
            absoluteSnapPosition: pairCenter,
            monomerPair: [monomerA, monomerB],
            // connectionLength: 0 is set to prioritize this type of snapping over others to prevent jumps
            connectionLength: 0,
            showGroupCenterSnapping: true,
          });
        }
      }
    }

    return results;
  }

  static determineAlignment(
    firstPosition: Vec2,
    secondPosition: Vec2,
  ): MonomersAlignment | null {
    const verticalDiff = Math.abs(firstPosition.y - secondPosition.y);
    const horizontalDiff = Math.abs(firstPosition.x - secondPosition.x);

    if (verticalDiff < MonomerSize && horizontalDiff >= MonomerSize) {
      return 'horizontal';
    } else if (horizontalDiff < MonomerSize && verticalDiff >= MonomerSize) {
      return 'vertical';
    }

    return null;
  }

  static checkMonomersAlignment(
    firstMonomer: BaseMonomer,
    secondMonomer: BaseMonomer,
    snapAlignment: MonomersAlignment,
    distance: number,
  ) {
    const alignment = this.determineAlignment(
      firstMonomer.center,
      secondMonomer.center,
    );

    if (alignment !== snapAlignment) {
      return false;
    }

    const distanceBetweenMonomers =
      alignment === 'horizontal'
        ? Math.abs(firstMonomer.center.x - secondMonomer.center.x)
        : Math.abs(firstMonomer.center.y - secondMonomer.center.y);

    return Math.abs(distanceBetweenMonomers - distance) < 0.0001;
  }

  static getNextMonomers(
    currentMonomer: BaseMonomer,
    visitedMonomers: Set<number>,
  ) {
    return currentMonomer.polymerBondsSortedByLength
      .map((bond) => bond.getAnotherMonomer(currentMonomer))
      .filter((monomer) => monomer && !visitedMonomers.has(monomer.id));
  }

  static findRemainingAlignedMonomers(
    startingMonomer: BaseMonomer,
    initialState: BaseMonomer[],
    alignment: MonomersAlignment,
    distance: number,
  ) {
    const visitedMonomers = new Set(initialState.map((monomer) => monomer.id));
    const remainingAlignedMonomers: BaseMonomer[] = [];

    const traverse = (currentMonomer: BaseMonomer) => {
      const nextMonomers = this.getNextMonomers(
        currentMonomer,
        visitedMonomers,
      );
      for (const nextMonomer of nextMonomers) {
        if (!nextMonomer) {
          continue;
        }

        if (
          this.checkMonomersAlignment(
            currentMonomer,
            nextMonomer,
            alignment,
            distance,
          )
        ) {
          visitedMonomers.add(nextMonomer.id);
          remainingAlignedMonomers.push(nextMonomer);
          traverse(nextMonomer);
        }
      }
    };

    traverse(startingMonomer);

    return remainingAlignedMonomers;
  }

  static calculateSideDistanceSnap(
    cursorPosition: Vec2,
    initialMonomer: BaseMonomer,
    connectedMonomer: BaseMonomer,
  ) {
    const bondToMonomerForAlignment =
      connectedMonomer.polymerBondsSortedByLength.find(
        (bond) => bond.getAnotherMonomer(connectedMonomer) !== initialMonomer,
      );
    if (!bondToMonomerForAlignment) {
      return { distanceSnapPosition: null };
    }

    const monomerForAlignment =
      bondToMonomerForAlignment.getAnotherMonomer(connectedMonomer);
    if (!monomerForAlignment) {
      return { distanceSnapPosition: null };
    }

    const alignment = this.determineAlignment(
      connectedMonomer.center,
      monomerForAlignment.center,
    );
    if (!alignment) {
      return { distanceSnapPosition: null };
    }

    const isHorizontal = alignment === 'horizontal';
    const primaryAxis: 'x' | 'y' = isHorizontal ? 'x' : 'y';
    const secondaryAxis: 'x' | 'y' = isHorizontal ? 'y' : 'x';

    if (
      Math.abs(
        cursorPosition[secondaryAxis] - connectedMonomer.center[secondaryAxis],
      ) >= MonomerSize
    ) {
      return { distanceSnapPosition: null };
    }

    const snapDistance = Math.abs(
      connectedMonomer.center[primaryAxis] -
        monomerForAlignment.center[primaryAxis],
    );
    const distanceToMonomerForSnapping = Math.abs(
      cursorPosition[primaryAxis] - connectedMonomer.center[primaryAxis],
    );
    if (
      Math.abs(distanceToMonomerForSnapping - snapDistance) >= HalfMonomerSize
    ) {
      return { distanceSnapPosition: null };
    }

    const sign = Math.sign(
      connectedMonomer.center[primaryAxis] - cursorPosition[primaryAxis],
    );
    const newPrimaryCoord =
      connectedMonomer.center[primaryAxis] - sign * snapDistance;
    const distanceSnapPosition = isHorizontal
      ? new Vec2(newPrimaryCoord, cursorPosition.y)
      : new Vec2(cursorPosition.x, newPrimaryCoord);

    const alignedMonomers = [
      initialMonomer,
      connectedMonomer,
      monomerForAlignment,
    ];
    const additionalAlignedMonomers = this.findRemainingAlignedMonomers(
      monomerForAlignment,
      alignedMonomers,
      alignment,
      snapDistance,
    );

    return {
      snapDistance,
      distanceSnapPosition,
      alignment,
      alignedMonomers: [...alignedMonomers, ...additionalAlignedMonomers],
    };
  }

  static calculateInBetweenDistanceSnap(
    cursorPosition: Vec2,
    initialMonomer: BaseMonomer,
    firstConnectedMonomer: BaseMonomer,
    secondConnectedMonomer: BaseMonomer,
    alignment: MonomersAlignment,
  ) {
    const isHorizontal = alignment === 'horizontal';
    const primaryAxis: 'x' | 'y' = isHorizontal ? 'x' : 'y';
    const secondaryAxis: 'x' | 'y' = isHorizontal ? 'y' : 'x';

    const firstDelta = Math.abs(
      cursorPosition[secondaryAxis] -
        firstConnectedMonomer.center[secondaryAxis],
    );
    const secondDelta = Math.abs(
      cursorPosition[secondaryAxis] -
        secondConnectedMonomer.center[secondaryAxis],
    );
    if (firstDelta >= MonomerSize || secondDelta >= MonomerSize) {
      return { distanceSnapPosition: null };
    }

    const distanceToMonomerForSnapping = Math.abs(
      cursorPosition[primaryAxis] - firstConnectedMonomer.center[primaryAxis],
    );
    const snapDistance =
      Math.abs(
        firstConnectedMonomer.center[primaryAxis] -
          secondConnectedMonomer.center[primaryAxis],
      ) / 2;
    if (
      Math.abs(distanceToMonomerForSnapping - snapDistance) >= HalfMonomerSize
    ) {
      return { distanceSnapPosition: null };
    }

    const midPoint =
      (firstConnectedMonomer.center[primaryAxis] +
        secondConnectedMonomer.center[primaryAxis]) /
      2;
    const distanceSnapPosition = isHorizontal
      ? new Vec2(midPoint, cursorPosition.y)
      : new Vec2(cursorPosition.x, midPoint);

    const alignedMonomers = [
      initialMonomer,
      firstConnectedMonomer,
      secondConnectedMonomer,
    ];

    const additionalAlignedMonomersFromOneSide =
      this.findRemainingAlignedMonomers(
        firstConnectedMonomer,
        alignedMonomers,
        alignment,
        snapDistance,
      );
    const additionalAlignedMonomersFromOtherSide =
      this.findRemainingAlignedMonomers(
        secondConnectedMonomer,
        alignedMonomers,
        alignment,
        snapDistance,
      );

    return {
      snapDistance,
      distanceSnapPosition,
      alignment,
      alignedMonomers: [
        ...alignedMonomers,
        ...additionalAlignedMonomersFromOneSide,
        ...additionalAlignedMonomersFromOtherSide,
      ],
    };
  }

  static calculateDistanceSnap(
    cursorPosition: Vec2,
    initialMonomer: BaseMonomer,
    connectedMonomer: BaseMonomer,
  ) {
    const secondShortestBond = initialMonomer.polymerBondsSortedByLength[1];
    if (!secondShortestBond) {
      return this.calculateSideDistanceSnap(
        cursorPosition,
        initialMonomer,
        connectedMonomer,
      );
    }

    const secondConnectedMonomer =
      secondShortestBond.getAnotherMonomer(initialMonomer);
    if (!secondConnectedMonomer) {
      return this.calculateSideDistanceSnap(
        cursorPosition,
        initialMonomer,
        connectedMonomer,
      );
    }

    const alignment = this.determineAlignment(
      connectedMonomer.center,
      secondConnectedMonomer.center,
    );

    return alignment
      ? this.calculateInBetweenDistanceSnap(
          cursorPosition,
          initialMonomer,
          connectedMonomer,
          secondConnectedMonomer,
          alignment,
        )
      : this.calculateSideDistanceSnap(
          cursorPosition,
          initialMonomer,
          connectedMonomer,
        );
  }

  private tryToSnap(event: MouseEvent, movementDelta: Vec2) {
    let snapPosition: Vec2 | undefined;
    const emptyResult: EmptySnapResult = {
      snapPosition: null,
      connectionLength: Infinity,
    };

    if (this.editor.mode.modeName === 'sequence-layout-mode') {
      return emptyResult;
    }
    const modifierKeyPressed = isMacOs ? event.metaKey : event.ctrlKey;
    const externalConnectionsToSelection =
      this.editor.drawingEntitiesManager.externalConnectionsToSelection;

    if (modifierKeyPressed || externalConnectionsToSelection.length === 0) {
      return emptyResult;
    }

    const snappingOptions: Array<
      SnapResult | EmptySnapResult | GroupCenterSnapResult
    > = externalConnectionsToSelection.map(
      ({ monomerFromSelection, monomerConnectedToSelection, bond }) => {
        const selectedMonomer = monomerFromSelection;
        const connectedMonomer = monomerConnectedToSelection;
        const connectionLength = Vec2.diff(
          monomerFromSelection.position,
          monomerConnectedToSelection.position,
        ).length();

        if (!connectedMonomer) {
          return emptyResult;
        }

        const {
          distanceSnapPosition,
          snapDistance,
          alignment,
          alignedMonomers,
        } = SelectBase.calculateDistanceSnap(
          selectedMonomer.position,
          selectedMonomer,
          connectedMonomer,
        );

        const { angleSnapPosition, snappedAngleRad } =
          SelectBase.calculateAngleSnap(
            selectedMonomer.position.add(movementDelta),
            connectedMonomer.position,
            this.editor.mode.modeName === 'snake-layout-mode' ? 90 : 30,
            snapDistance,
          );

        const { bondLengthSnapPosition } = SelectBase.calculateBondLengthSnap(
          selectedMonomer.position,
          connectedMonomer.position,
          snappedAngleRad,
        );

        if (bondLengthSnapPosition) {
          snapPosition = bondLengthSnapPosition;
        } else if (angleSnapPosition) {
          snapPosition = angleSnapPosition;
        } else if (distanceSnapPosition) {
          snapPosition = distanceSnapPosition;
        }

        if (!snapPosition) {
          return emptyResult;
        }

        const movementDeltaLength = movementDelta.length();

        const thresholdValue =
          Boolean(distanceSnapPosition) && Boolean(angleSnapPosition)
            ? HalfMonomerSize + 0.1
            : HalfMonomerSize;

        if (movementDeltaLength >= thresholdValue) {
          return emptyResult;
        }

        const shouldShowAngleSnapping = Boolean(angleSnapPosition);
        const shouldShowBondLengthSnapping = Boolean(bondLengthSnapPosition);
        const shouldShowDistanceSnapping =
          !shouldShowBondLengthSnapping && Boolean(distanceSnapPosition);

        if (
          !shouldShowAngleSnapping &&
          !shouldShowBondLengthSnapping &&
          !shouldShowDistanceSnapping
        ) {
          return emptyResult;
        }

        return {
          snapPosition: snapPosition.sub(selectedMonomer.position),
          showAngleSnapping: shouldShowAngleSnapping,
          bond,
          connectedMonomer,
          showBondLengthSnapping: shouldShowBondLengthSnapping,
          showDistanceSnapping: shouldShowDistanceSnapping,
          showGroupCenterSnapping: false,
          alignment,
          alignedMonomers,
          connectionLength,
        };
      },
    );

    const selectedMonomers =
      this.editor.drawingEntitiesManager.selectedMonomers;

    if (
      externalConnectionsToSelection.length >= 2 &&
      selectedMonomers.length >= 2
    ) {
      const connectedMonomers = externalConnectionsToSelection.map(
        ({ monomerConnectedToSelection }) => monomerConnectedToSelection,
      );
      const groupCenterSnapResult = SelectBase.calculateGroupCenterSnapPosition(
        selectedMonomers,
        connectedMonomers,
        movementDelta,
      );
      const firstGroupCenterSnapResult = groupCenterSnapResult[0];

      if (firstGroupCenterSnapResult) {
        snappingOptions.push(firstGroupCenterSnapResult);
      }
    }

    snappingOptions.sort((a, b) => {
      return a.connectionLength - b.connectionLength;
    });

    return snappingOptions[0] ?? emptyResult;
  }

  private handleAutoScrollDuringSelection(event: MouseEvent) {
    if (!this.autoScrollEnabled) {
      this.cancelAutoScroll();
      return;
    }

    const canvasWrapperNode = this.editor.zoomTool.canvasWrapper?.node();
    if (!canvasWrapperNode) {
      this.cancelAutoScroll();
      return;
    }

    const rect = canvasWrapperNode.getBoundingClientRect();
    const threshold = SelectBase.AUTO_SCROLL_EDGE_THRESHOLD;

    const distanceFromTop = event.clientY - rect.top;
    const distanceFromBottom = rect.bottom - event.clientY;
    const distanceFromLeft = event.clientX - rect.left;
    const distanceFromRight = rect.right - event.clientX;

    // Note: D3 zoom translateBy moves viewport, not content.
    // Negative values move viewport up (content appears to scroll down)
    // Positive values move viewport down (content appears to scroll up)
    let deltaX = 0;
    let deltaY = 0;

    if (distanceFromTop < threshold) {
      deltaY = SelectBase.AUTO_SCROLL_SPEED;
    } else if (distanceFromBottom < threshold) {
      deltaY = -SelectBase.AUTO_SCROLL_SPEED;
    }

    if (distanceFromLeft < threshold) {
      deltaX = SelectBase.AUTO_SCROLL_SPEED;
    } else if (distanceFromRight < threshold) {
      deltaX = -SelectBase.AUTO_SCROLL_SPEED;
    }

    if (deltaX === 0 && deltaY === 0) {
      this.cancelAutoScroll();
      return;
    }

    this.autoScrollDelta.x = deltaX;
    this.autoScrollDelta.y = deltaY;

    if (this.autoScrollRequestAnimationFrameID === null) {
      this.autoScrollRequestAnimationFrameID = requestAnimationFrame(() =>
        this.performAutoScroll(),
      );
    }
  }

  private performAutoScroll() {
    if (
      this.mode !== 'selecting' ||
      this.autoScrollRequestAnimationFrameID === null
    ) {
      this.autoScrollRequestAnimationFrameID = null;
      return;
    }

    this.editor.zoomTool.scrollBy(
      this.autoScrollDelta.x,
      this.autoScrollDelta.y,
    );
    this.autoScrollRequestAnimationFrameID = requestAnimationFrame(() =>
      this.performAutoScroll(),
    );
  }

  private onMouseDownResizeHandle({
    entity,
    handle,
  }: ResizeHandleMouseDownPayload) {
    if (this.mode !== 'standby') {
      return;
    }

    this.mode = 'resizing';
    this.resizeContext = {
      entity,
      handle,
      startPosition: [new Vec2(entity.pos[0]), new Vec2(entity.pos[1])],
    };
  }

  private resize() {
    if (!this.resizeContext) {
      return;
    }

    const { entity, handle } = this.resizeContext;
    const cursorPosition = Coordinates.canvasToModel(
      this.editor.lastCursorPositionOfCanvas,
    );

    this.editor.renderersContainer.update(
      this.editor.drawingEntitiesManager.resizeEntity(
        entity,
        entity.getResizedPositions(handle, cursorPosition),
      ),
    );
    this.updateResizeHandlesView();
  }

  private finishResize() {
    const resizeContext = this.resizeContext;
    this.resizeContext = undefined;

    if (!resizeContext) {
      return;
    }

    const { entity, startPosition } = resizeContext;
    const hasChanged = entity.pos.some(
      (position, index) => !position.equals(startPosition[index]),
    );

    if (hasChanged) {
      EditorHistory.getInstance(this.editor).update(
        this.editor.drawingEntitiesManager.resizeEntity(
          entity,
          entity.pos,
          startPosition,
        ),
      );
    }
  }

  dblclick(event: MouseEvent) {
    const renderer = (event.target as { __data__?: unknown } | null)?.__data__;

    if (
      renderer instanceof TextRenderer &&
      !this.editor.isSequenceEditInRNABuilderMode
    ) {
      editTextInEditor(this.editor, renderer.text);
    }
  }

  mousemove(event: MouseEvent) {
    if (this.mode === 'standby') {
      return;
    }

    if (this.mode === 'resizing') {
      this.resize();
      return;
    }

    if (this.mode === 'selecting') {
      this.handleAutoScrollDuringSelection(event);
      this.updateSelectionViewParams();
      this.onSelectionMove(event.shiftKey);
      return;
    }

    if (this.mode === 'rotating') {
      this.handleRotationMove(event);
      return;
    }

    if (this.mode === 'rotating-center') {
      const cursorCanvas = Coordinates.viewToCanvas(
        this.editor.lastCursorPosition,
      );
      this.userRotationCenter = Coordinates.canvasToModel(cursorCanvas);
      this.updateRotationView();
      return;
    }

    this.moveSelection(event);
  }

  private moveSelection(event: MouseEvent) {
    const movementDelta = this.getMovementDelta();
    const modelChanges = new Command();
    const snapResult = this.tryToSnap(event, movementDelta);

    this.editor.transientDrawingView.clear();

    modelChanges.merge(
      this.editor.drawingEntitiesManager.moveSelectedDrawingEntities(
        snapResult.snapPosition ?? movementDelta,
      ),
    );

    if (snapResult.snapPosition) {
      this.showSnapPreview(snapResult);
    }

    this.mousePositionAfterMove = this.editor.lastCursorPositionOfCanvas;

    requestAnimationFrame(() => {
      this.editor.renderersContainer.update(modelChanges);
      this.editor.drawingEntitiesManager.rerenderBondsOverlappedByMonomers();
      this.editor.transientDrawingView.update();
    });
  }

  private getMovementDelta() {
    if (!this.firstMonomerPositionBeforeMove) {
      this.firstMonomerPositionBeforeMove = this.editor.drawingEntitiesManager
        .selectedMonomers[0]?.position
        ? new Vec2(
            this.editor.drawingEntitiesManager.selectedMonomers[0]?.position,
          )
        : undefined;
    }

    const firstMonomerPosition =
      this.editor.drawingEntitiesManager.selectedMonomers[0]?.position;
    const distanceBetweenFirstMonomerAndCursorBeforeMove =
      this.firstMonomerPositionBeforeMove &&
      Vec2.diff(
        Coordinates.modelToCanvas(this.firstMonomerPositionBeforeMove),
        this.mousePositionBeforeMove,
      );
    const distanceBetweenFirstMonomerAndCursor =
      firstMonomerPosition &&
      Vec2.diff(
        Coordinates.modelToCanvas(firstMonomerPosition),
        this.editor.lastCursorPositionOfCanvas,
      );
    const firstMonomerPositionDelta =
      distanceBetweenFirstMonomerAndCursorBeforeMove &&
      distanceBetweenFirstMonomerAndCursor &&
      Vec2.diff(
        distanceBetweenFirstMonomerAndCursorBeforeMove,
        distanceBetweenFirstMonomerAndCursor,
      );
    return Coordinates.canvasToModel(
      firstMonomerPositionDelta ||
        new Vec2(
          this.editor.lastCursorPositionOfCanvas.x -
            this.mousePositionAfterMove.x,
          this.editor.lastCursorPositionOfCanvas.y -
            this.mousePositionAfterMove.y,
        ),
    );
  }

  private showSnapPreview(snapResult: SnapResult | GroupCenterSnapResult) {
    if (isGroupCenterSnapResult(snapResult)) {
      this.editor.transientDrawingView.showGroupCenterSnap({
        isVertical: snapResult.isVertical,
        absoluteSnapPosition: snapResult.absoluteSnapPosition,
        monomerPair: snapResult.monomerPair,
      });
      return;
    }

    const {
      showAngleSnapping: shouldShowAngleSnapping,
      connectedMonomer,
      bond,
      showBondLengthSnapping: shouldShowBondLengthSnapping,
      showDistanceSnapping: shouldShowDistanceSnapping,
      alignment,
      alignedMonomers,
    } = snapResult;

    if (shouldShowAngleSnapping) {
      this.editor.transientDrawingView.showAngleSnap({
        connectedMonomer,
        polymerBond: bond,
        isBondLengthSnapped: shouldShowBondLengthSnapping,
      });
    }

    if (shouldShowBondLengthSnapping) {
      this.editor.transientDrawingView.showBondSnap(bond);
    }

    if (shouldShowDistanceSnapping) {
      this.editor.transientDrawingView.showDistanceSnap({
        alignment,
        alignedMonomers,
      });
    }
  }

  mouseup(event: MouseEvent) {
    const renderer = event.target?.__data__;

    try {
      if (this.mode === 'resizing') {
        this.finishResize();
        return;
      }

      if (this.mode === 'rotating') {
        this.finishRotation();
        return;
      }

      if (this.mode === 'rotating-center') {
        this.mode = 'standby';
        this.updateRotationView();
        return;
      }

      if (
        this.mode === 'moving' &&
        (renderer?.drawingEntity?.selected ||
          this.editor.drawingEntitiesManager.selectedEntitiesArr.length > 0)
      ) {
        this.finishMovement();
      }
    } finally {
      this.firstMonomerPositionBeforeMove = undefined;
      this.stopMovement();
      this.setSelectedEntities();
    }
  }

  private finishMovement() {
    const history = EditorHistory.getInstance(this.editor);
    const selectedMonomers =
      this.editor.drawingEntitiesManager.selectedMonomers;
    const hasMonomerSelection = selectedMonomers.length > 0;
    if (hasMonomerSelection) {
      const firstMonomerCurrentPosition = selectedMonomers[0]?.position;
      const actualMovementDelta =
        firstMonomerCurrentPosition && this.firstMonomerPositionBeforeMove
          ? Vec2.diff(
              firstMonomerCurrentPosition,
              this.firstMonomerPositionBeforeMove,
            )
          : undefined;
      const epsilon = 0.001; // small epsilon at which snapping is not triggered
      if (!actualMovementDelta || actualMovementDelta.length() < epsilon) {
        return;
      }

      const modelChanges =
        this.editor.drawingEntitiesManager.moveSelectedDrawingEntities(
          new Vec2(0, 0),
          actualMovementDelta,
        );
      history.update(modelChanges);
    } else {
      const canvasDelta = Vec2.diff(
        this.mousePositionAfterMove,
        this.mousePositionBeforeMove,
      );
      if (canvasDelta.length() === 0) {
        return;
      }

      const fullMovementOffset = Coordinates.canvasToModel(canvasDelta);
      const modelChanges =
        this.editor.drawingEntitiesManager.moveSelectedDrawingEntities(
          new Vec2(0, 0),
          fullMovementOffset,
        );
      history.update(modelChanges);
    }
  }

  mouseOverDrawingEntity(event: MouseEvent): void {
    const renderer = SelectBase.getRendererFromEvent<BaseRenderer>(event);
    if (!renderer) {
      return;
    }
    const modelChanges =
      this.editor.drawingEntitiesManager.intendToSelectDrawingEntity(
        renderer.drawingEntity,
      );
    this.editor.renderersContainer.update(modelChanges);
  }

  mouseLeaveDrawingEntity(event: MouseEvent): void {
    const renderer = SelectBase.getRendererFromEvent<BaseRenderer>(event);
    if (!renderer) {
      return;
    }

    const modelChanges =
      this.editor.drawingEntitiesManager.cancelIntentionToSelectDrawingEntity(
        renderer.drawingEntity,
      );
    this.editor.renderersContainer.update(modelChanges);
  }

  public mouseOverPolymerBond(event: MouseEvent): void {
    if (event.buttons === 1) {
      return;
    }

    const renderer = SelectBase.getRendererFromEvent<
      FlexModePolymerBondRenderer | SnakeModePolymerBondRenderer
    >(event);
    if (!renderer) {
      return;
    }

    const modelChanges =
      this.editor.drawingEntitiesManager.showPolymerBondInformation(
        renderer.polymerBond,
      );
    this.editor.renderersContainer.update(modelChanges);
  }

  public mouseLeavePolymerBond(event: MouseEvent): void {
    const renderer = SelectBase.getRendererFromEvent<
      FlexModePolymerBondRenderer | SnakeModePolymerBondRenderer
    >(event);
    if (!renderer?.polymerBond) {
      return;
    }

    const modelChanges =
      this.editor.drawingEntitiesManager.hidePolymerBondInformation(
        renderer.polymerBond,
      );
    this.editor.renderersContainer.update(modelChanges);
  }

  setSelectedEntities() {
    this.previousSelectedEntities =
      this.editor.drawingEntitiesManager.selectedEntities;
    this.editor.events.selectEntities.dispatch(
      this.previousSelectedEntities.map((entity) => entity[1]),
    );
    this.updateRotationView();
  }

  protected updateResizeHandlesView() {
    const entities =
      this.editor.drawingEntitiesManager.selectedEntitiesArr.filter(
        (entity): entity is SimpleObject | Image =>
          entity instanceof SimpleObject || entity instanceof Image,
      );

    if (
      entities.length === 0 ||
      (this.mode !== 'standby' && this.mode !== 'resizing')
    ) {
      this.editor.transientDrawingView.hideResizeHandles();
    } else {
      this.editor.transientDrawingView.showResizeHandles({ entities });
    }

    this.editor.transientDrawingView.update();
  }

  protected updateRotationView() {
    const selectedEntities =
      this.editor.drawingEntitiesManager.selectedEntitiesArr;
    const selectedMonomersAndAtoms = selectedEntities.filter(
      (entity) => entity instanceof BaseMonomer || entity instanceof Atom,
    );

    if (
      selectedMonomersAndAtoms.length < 2 ||
      this.editor.mode.modeName === 'sequence-layout-mode' ||
      (this.mode !== 'standby' && this.mode !== 'rotating-center')
    ) {
      this.editor.transientDrawingView.hideRotation();
      this.editor.transientDrawingView.update();
      return;
    }

    const bbox =
      this.editor.drawingEntitiesManager.getSelectedEntitiesBoundingBox();
    const center =
      this.userRotationCenter ??
      this.editor.drawingEntitiesManager.getSelectedEntitiesCenter();

    if (!bbox || !center) {
      this.editor.transientDrawingView.hideRotation();
      this.editor.transientDrawingView.update();
      return;
    }

    const viewParameters = this.buildRotationViewParams(center, bbox);
    this.editor.transientDrawingView.showRotation(viewParameters);
    this.editor.transientDrawingView.update();
  }

  /**
  Mirrors micro mode's rotate tool, which snaps to `SettingsService`'s
  `rotationStep` (see `utils.setFracAngle`/`fracAngle`). Falls back to the
  schema default when no ketcher instance/settings service is registered
  (e.g. in unit tests).
  */
  private getRotationSnapAngle(): number {
    return (
      SettingsManager.getLiveSettings(() => this.editor.ketcherId)
        ?.rotationStep ?? SelectBase.ROTATION_SNAP_ANGLE_DEFAULT
    );
  }

  protected handleRotationMove(event: MouseEvent) {
    if (!this.rotationCenter) return;

    const canvasCenter = Coordinates.modelToCanvas(this.rotationCenter);
    const cursorPos = this.editor.lastCursorPositionOfCanvas;

    const currentAngle = Math.atan2(
      cursorPos.y - canvasCenter.y,
      cursorPos.x - canvasCenter.x,
    );

    let angleDelta = currentAngle - this.rotationStartAngle;
    let angleDeltaDegrees = (angleDelta * 180) / Math.PI;

    // Snap to the user's rotation-step increments, same as micro mode's rotate tool
    if (!event.ctrlKey) {
      const snapAngle = this.getRotationSnapAngle();
      angleDeltaDegrees = Math.round(angleDeltaDegrees / snapAngle) * snapAngle;
      angleDelta = (angleDeltaDegrees * Math.PI) / 180;
    }

    // Calculate the incremental rotation needed
    const incrementalDegrees = angleDeltaDegrees - this.currentRotationAngle;
    this.currentRotationAngle = angleDeltaDegrees;

    const modelChanges =
      this.editor.drawingEntitiesManager.rotateSelectedDrawingEntities(
        this.rotationCenter,
        incrementalDegrees,
        true,
      );

    requestAnimationFrame(() => {
      this.editor.renderersContainer.update(modelChanges);
      this.editor.drawingEntitiesManager.rerenderBondsOverlappedByMonomers();

      const bbox =
        this.editor.drawingEntitiesManager.getSelectedEntitiesBoundingBox();
      if (!bbox || !this.rotationCenter) {
        return;
      }

      const viewParams = this.buildRotationViewParams(
        this.rotationCenter,
        bbox,
        this.rotationStartAngle,
      );
      this.editor.transientDrawingView.showRotation({
        ...viewParams,
        rotationAngle: angleDelta,
        isRotating: true,
      });
      this.editor.transientDrawingView.update();
    });
  }

  protected finishRotation() {
    const history = EditorHistory.getInstance(this.editor);

    if (
      !this.rotationCenter ||
      Math.abs(this.currentRotationAngle) < SelectBase.ROTATION_ANGLE_EPSILON
    ) {
      this.mode = 'standby';
      this.rotationCenter = undefined;
      this.userRotationCenter = undefined;
      this.currentRotationAngle = 0;
      this.rotationStartPositions.clear();
      this.updateRotationView();
      return;
    }

    const modelChanges =
      this.editor.drawingEntitiesManager.createRotationHistoryCommand(
        this.rotationStartPositions,
      );

    history.update(modelChanges);

    this.mode = 'standby';
    this.rotationCenter = undefined;
    this.userRotationCenter = undefined;
    this.currentRotationAngle = 0;
    this.rotationStartPositions.clear();
    this.updateRotationView();
  }

  private cancelAutoScroll() {
    if (this.autoScrollRequestAnimationFrameID !== null) {
      cancelAnimationFrame(this.autoScrollRequestAnimationFrameID);
      this.autoScrollRequestAnimationFrameID = null;
    }
    this.autoScrollDelta.x = 0;
    this.autoScrollDelta.y = 0;
  }

  destroy() {
    this.cancelAutoScroll();
    this.canvasResizeObserver?.disconnect();
    this.rotationHandleUnsubscribe?.();
    this.rotationCenterUnsubscribe?.();
    this.resizeHandleUnsubscribe?.();
    this.editor.events.selectEntities.remove(this.selectEntitiesHandler);
    this.editor.events.modelChange.remove(this.modelChangeHandler);
    this.editor.transientDrawingView.hideResizeHandles();

    const nextTool = this.editor.selectedTool;
    if (nextTool?.name === 'eraser-tool' || this.editor.isHandToolSelected) {
      return;
    }

    const modelChanges =
      this.editor.drawingEntitiesManager.unselectAllDrawingEntities();
    SequenceRenderer.unselectEmptyAndBackboneSequenceNodes();

    this.editor.renderersContainer.update(modelChanges);
  }

  public stopMovement() {
    this.cancelAutoScroll();
    this.mode = 'standby';
    this.editor.transientDrawingView.clear();
  }
}

export { SelectBase };
