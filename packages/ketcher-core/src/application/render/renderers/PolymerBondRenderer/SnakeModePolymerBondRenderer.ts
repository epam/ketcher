import { SnakeMode } from 'application/editor/modes/SnakeMode';
import { editorEvents } from 'application/editor/editorEvents';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { PolymerBondRendererStartAndEndPositions } from 'application/render/renderers/PolymerBondRenderer/PolymerBondRenderer.types';
import {
  type OuterConnectionLane,
  type SideConnectionLaneRoute,
  SideChainConnectionBondRendererUtility,
} from 'application/render/renderers/PolymerBondRenderer/SideChainConnectionBondRendererUtility';
import { SVGPathDAttributeUtility } from 'application/render/renderers/PolymerBondRenderer/SVGPathDAttributeUtility';
import type { D3SvgElementSelection } from 'application/render/types';
import { assert } from 'utilities';
import { type BaseMonomer, Phosphate, Vec2 } from 'domain/entities';
import type { Cell } from 'domain/entities/canvas-matrix/Cell';
import {
  type Connection,
  type ConnectionDirectionInDegrees,
  type ConnectionDirectionOfLastCell,
} from 'domain/entities/canvas-matrix/Connection';
import { HydrogenBond } from 'domain/entities/HydrogenBond';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import type { CanvasMatrix } from 'domain/entities/canvas-matrix/CanvasMatrix';
import type { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import { getSugarFromRnaBase } from 'domain/helpers/monomers';
import { areSingleNucleotidesPairedAtBaseAndPhosphate } from 'domain/helpers/chains';
import { isNumber } from 'lodash';
import { BaseRenderer } from '../BaseRenderer';
import {
  SELECTION_COLOR,
  SELECTION_HOVERED_COLOR,
} from 'application/render/renderers/constants';
import {
  CORNER_LENGTH,
  DOUBLE_CORNER_LENGTH,
  generateCornerFromBottomToRight,
  generateCornerFromLeftToBottom,
  generateCornerFromLeftToTop,
  generateCornerFromRightToBottom,
  generateCornerFromRightToTop,
  generateCornerFromTopToLeft,
  generateCornerFromTopToRight,
} from './helpers';
import { SnakeLayoutCellWidth } from 'domain/constants';

enum LineDirection {
  Horizontal = 'Horizontal',
  Vertical = 'Vertical',
}

const LINE_FROM_MONOMER_LENGTH = 15;
const VERTICAL_LINE_LENGTH = 21;
const RNA_ANTISENSE_CHAIN_VERTICAL_LINE_LENGTH = 20;
const RNA_SENSE_CHAIN_VERTICAL_LINE_LENGTH = 210;
// Keep the first lane 12 px inside the backbone return.
const OUTER_CONNECTION_BASE_OFFSET =
  LINE_FROM_MONOMER_LENGTH + CORNER_LENGTH - 12;
const OUTER_CONNECTION_LANE_SPACING = 8;
// Give phosphate fallbacks extra clearance, using half the cell-based detour spacing.
const PHOSPHATE_CONNECTION_MARGIN =
  (LINE_FROM_MONOMER_LENGTH + CORNER_LENGTH + SnakeLayoutCellWidth / 2) / 2;

type OuterConnectionSide = -1 | 1;

const outerConnectionLanes = new WeakMap<
  CanvasMatrix,
  Map<number, OuterConnectionLane>
>();

// TODO?: Can it be moved to `SideChainConnectionBondRendererUtility`?
const SIDE_CONNECTION_BODY_ELEMENT_CLASS = 'polymer-bond-body';

// TODO: Need to split the class by three:
//  - `SnakeModeBackboneBondRenderer` (black “snake” line)
//  - `SnakeModeSideChainBondRenderer` (blue “snake” line)
//  - `SnakeModeRNABaseAndSugarBondRenderer` (black straight line)
export class SnakeModePolymerBondRenderer extends BaseRenderer {
  public static invalidateOuterConnectionLanes(
    matrix?: CanvasMatrix,
  ): Iterable<number> {
    if (!matrix) return [];
    const lanes = outerConnectionLanes.get(matrix);
    outerConnectionLanes.delete(matrix);
    return lanes?.keys() ?? [];
  }

  private readonly editorEvents: typeof editorEvents;
  private isSnakeBond = false; // `SnakeModeBackboneBondRenderer` or `SnakeModeRNABaseAndSugarBondRenderer`.
  // TODO: Specify the types.
  private selectionElement;
  private path = '';
  private previousStateOfIsMonomersOnSameHorizontalLine = false;
  private sideConnectionBondTurnPoint?: number;
  private hoverLineAreaElement?: D3SvgElementSelection<SVGLineElement, void>;
  declare public bodyElement?:
    | D3SvgElementSelection<SVGLineElement, this>
    | D3SvgElementSelection<SVGPathElement, this>;

  constructor(public readonly polymerBond: PolymerBond) {
    super(polymerBond);
    this.polymerBond.setRenderer(this);
    this.editorEvents = editorEvents;
    this.calculateIsSnakeBond();
  }

  private get isHydrogenBond() {
    return this.polymerBond instanceof HydrogenBond;
  }

  private get scaledPosition(): PolymerBondRendererStartAndEndPositions {
    // we need to convert monomer coordinates(stored in angstroms) to pixels.
    // it needs to be done in view layer of application (like renderers)
    const startPositionInPixels = Coordinates.modelToCanvas(
      this.polymerBond.startPosition,
    );

    const endPositionInPixels = Coordinates.modelToCanvas(
      this.polymerBond.endPosition,
    );

    return {
      startPosition: startPositionInPixels,
      endPosition: endPositionInPixels,
    };
  }

  // TODO: Delete.
  public get isSnake(): true {
    return true;
  }

  public get rootBBox(): DOMRect | undefined {
    const rootNode = this.rootElement?.node();
    return rootNode ? rootNode.getBBox() : undefined;
  }

  public get width(): number {
    return this.rootBBox?.width ?? 0;
  }

  public get height(): number {
    return this.rootBBox?.height ?? 0;
  }

  public getSideConnectionEndpointAngle(monomer: BaseMonomer): number {
    const editor = provideEditorInstance();
    const matrix = editor.drawingEntitiesManager.canvasMatrix;
    const cells = matrix?.polymerBondToCells.get(this.polymerBond);
    if (!matrix || !cells) {
      return this.getCellBasedEndpointAngle(monomer, cells);
    }

    const { monomerToChain } = matrix;
    const outerSide = this.getOuterConnectionSide(
      cells,
      this.polymerBond,
      monomerToChain,
    );

    if (outerSide !== undefined) {
      const facingAngle = this.getFacingPhosphateEndpointAngle(
        monomer,
        monomerToChain,
      );
      if (facingAngle !== undefined) {
        return facingAngle;
      }
      return outerSide === -1 ? 0 : Math.PI;
    }

    const firstConnection = matrix.polymerBondToConnections.get(
      this.polymerBond,
    )?.[0];
    if (
      this.getLeftDetourStartMonomer(cells, firstConnection, monomerToChain) ===
      monomer
    ) {
      return 0;
    }

    return this.getCellBasedEndpointAngle(monomer, cells);
  }

  private getFacingPhosphateEndpointAngle(
    monomer: BaseMonomer,
    monomerToChain: ChainsCollection['monomerToChain'],
  ): number | undefined {
    const { firstMonomer, secondMonomer } = this.polymerBond;
    if (
      secondMonomer &&
      this.isPairedSingleNucleotidePhosphateConnection(
        firstMonomer,
        secondMonomer,
        monomerToChain,
      )
    ) {
      const facing = this.getFacingPhosphateRoute(
        firstMonomer,
        secondMonomer,
        this.scaledPosition.startPosition,
        this.scaledPosition.endPosition,
      );
      if (facing) {
        const side = monomer === firstMonomer ? facing.side : -facing.side;
        return side === 1 ? Math.PI : 0;
      }
    }
    return undefined;
  }

  private getCellBasedEndpointAngle(
    monomer: BaseMonomer,
    cells: Cell[] | undefined,
  ): number {
    const startCell = cells?.[0];
    const endCell = cells?.at(-1);
    const startCellDirection = startCell?.connections?.find(
      (connection) => connection.polymerBond === this.polymerBond,
    )?.direction;
    const endCellDirection = endCell?.connections?.find(
      (connection) => connection.polymerBond === this.polymerBond,
    )?.direction;
    const startCellMonomer = startCell?.monomer;
    const endpointDirection =
      monomer === startCellMonomer ? startCellDirection : endCellDirection;
    const startCellNormalizedDirection = isNumber(startCellDirection)
      ? startCellDirection
      : startCellDirection?.y;
    const endCellNormalizedDirection = isNumber(endCellDirection)
      ? endCellDirection
      : endCellDirection?.y;
    const normalizedDirection = isNumber(endpointDirection)
      ? endpointDirection
      : endpointDirection?.y;
    const endpointAngle =
      normalizedDirection === 0 ? -Math.PI / 2 : Math.PI / 2;

    if (startCellDirection === 90 && endCellDirection === 90) {
      // A straight vertical bond uses opposite angles at its two endpoints.
      return monomer === startCellMonomer ? -Math.PI / 2 : Math.PI / 2;
    }

    if (
      startCellNormalizedDirection === 0 &&
      endCellNormalizedDirection === 270
    ) {
      // Horizontal bond.
      return Math.PI / 2;
    }

    return endpointAngle;
  }

  public moveSelection(): void {
    if (
      this.previousStateOfIsMonomersOnSameHorizontalLine ===
      this.polymerBond.isHorizontal
    ) {
      assert(this.rootElement);
      this.moveStart();
      this.moveEnd();
    } else {
      this.remove();
      this.show();
    }
    this.previousStateOfIsMonomersOnSameHorizontalLine =
      this.polymerBond.isHorizontal;
  }

  public appendBond(rootElement: D3SvgElementSelection<SVGGElement, void>) {
    const editor = provideEditorInstance();
    const matrix = editor.drawingEntitiesManager.canvasMatrix;
    const cells = matrix?.polymerBondToCells.get(this.polymerBond);

    if (
      matrix &&
      cells &&
      (this.polymerBond.isSideChainConnection ||
        this.isSideChainLikeBackbone) &&
      (!this.isHydrogenBond || editor.mode instanceof SnakeMode)
    ) {
      this.appendSideConnectionBond(rootElement, cells, matrix);
    } else if (
      this.isSnakeBond &&
      this.polymerBond.finished &&
      !this.polymerBond.isHorizontal
    ) {
      this.appendSnakeBond(rootElement);
    } else {
      this.appendBondGraph(rootElement);
    }

    return this.bodyElement;
  }

  // TODO: Specify the types.
  public appendSnakeBond(rootElement) {
    const startPosition = this.scaledPosition.startPosition;
    const endPosition = this.scaledPosition.endPosition;
    this.updateSnakeBondPath(startPosition, endPosition);

    this.bodyElement = rootElement
      .append('path')
      .attr('stroke', this.polymerBond.finished ? '#333333' : '#0097A8')
      .attr('stroke-width', 1)
      .attr('class', 'selection-area')
      .attr('d', this.path)
      .attr('fill-opacity', 0)
      .attr('pointer-events', 'stroke')
      .attr('data-testid', 'bond')
      .attr('data-bondtype', 'covalent')
      .attr('data-bondid', this.polymerBond.id)
      .attr('data-frommonomerid', this.polymerBond.firstMonomer.id)
      .attr('data-tomonomerid', this.polymerBond.secondMonomer?.id)
      .attr(
        'data-fromattachmentpoint',
        this.polymerBond.firstMonomer.getAttachmentPointByBond(
          this.polymerBond,
        ),
      )
      .attr(
        'data-toattachmentpoint',
        this.polymerBond.secondMonomer?.getAttachmentPointByBond(
          this.polymerBond,
        ),
      );
    return this.bodyElement;
  }

  private appendSideConnectionBond(
    rootElement: D3SvgElementSelection<SVGGElement, void>,
    cells: Cell[],
    matrix: CanvasMatrix,
  ) {
    return this.appendSideConnectionPath(
      rootElement,
      this.buildSideConnectionPath(cells, matrix),
    );
  }

  public hasStaleSideConnectionPath(matrix?: CanvasMatrix): boolean {
    const cells = matrix?.polymerBondToCells.get(this.polymerBond);
    return !!(
      matrix &&
      cells &&
      this.bodyElement
        ?.attr('class')
        ?.includes(SIDE_CONNECTION_BODY_ELEMENT_CLASS) &&
      this.path !== this.buildSideConnectionPath(cells, matrix)
    );
  }

  private buildSideConnectionPath(cells: Cell[], matrix: CanvasMatrix): string {
    // The turn point is shared only between the segments of a single draw.
    // Reusing the value from a previous draw (e.g. after dragging monomers)
    // makes the path follow stale geometry and breaks the rounded corners.
    this.sideConnectionBondTurnPoint = undefined;

    const firstCell = cells[0];
    const isFirstMonomerOfBondInFirstCell = firstCell.node?.monomers.includes(
      this.polymerBond.firstMonomer,
    );
    const startPosition = isFirstMonomerOfBondInFirstCell
      ? this.scaledPosition.startPosition
      : this.scaledPosition.endPosition;
    const endPosition = isFirstMonomerOfBondInFirstCell
      ? this.scaledPosition.endPosition
      : this.scaledPosition.startPosition;
    const startMonomer = isFirstMonomerOfBondInFirstCell
      ? this.polymerBond.firstMonomer
      : this.polymerBond.secondMonomer;
    const endMonomer = isFirstMonomerOfBondInFirstCell
      ? this.polymerBond.secondMonomer
      : this.polymerBond.firstMonomer;

    const { monomerToChain } = matrix;
    const outerSide = this.getOuterConnectionSide(
      cells,
      this.polymerBond,
      monomerToChain,
    );

    if (startMonomer && endMonomer && outerSide !== undefined) {
      const connectAcrossColumns =
        this.isPairedSingleNucleotidePhosphateConnection(
          startMonomer,
          endMonomer,
          monomerToChain,
        );
      return this.buildOuterConnectionPath(
        startMonomer,
        endMonomer,
        startPosition,
        endPosition,
        outerSide,
        matrix,
        connectAcrossColumns,
      );
    }

    return this.buildCellBasedConnectionPath(
      cells,
      startPosition,
      endPosition,
      monomerToChain,
    );
  }

  private buildCellBasedConnectionPath(
    cells: Cell[],
    startPosition: Vec2,
    endPosition: Vec2,
    monomerToChain: ChainsCollection['monomerToChain'],
  ): string {
    const firstCell = cells[0];
    // The fallback path uses the cell offsets to route around other bonds.
    const firstCellConnection = firstCell.connections.find(
      (connection: Connection): boolean => {
        return connection.polymerBond === this.polymerBond;
      },
    ) as Connection;
    const isVerticalConnection = firstCellConnection.isVertical;
    // A vertical route can stay straight when every intermediate cell is empty and in the same column.
    const isStraightVerticalConnection =
      (cells.length === 2 ||
        cells.reduce(
          (isStraight: boolean, cell: Cell, index: number): boolean => {
            return !isStraight || index === 0 || index === cells.length - 1
              ? isStraight
              : cell.x === firstCell.x && !cell.monomer;
          },
          true,
        )) &&
      isVerticalConnection;
    const isTwoNeighborRowsConnection = cells.every(
      (cell) => cell.y === firstCell.y || cell.y === firstCell.y + 1,
    );

    const leftDetourStart = this.getLeftDetourStartMonomer(
      cells,
      firstCellConnection,
      monomerToChain,
    );
    const startAnchor = leftDetourStart
      ? this.getSideAnchor(leftDetourStart, startPosition, -1)
      : startPosition;
    const xDirection =
      startPosition.x >= (this.sideConnectionBondTurnPoint ?? endPosition.x)
        ? 180
        : 0;
    let pathDAttributeValue =
      SVGPathDAttributeUtility.generateMoveTo(startAnchor.x, startAnchor.y) +
      ' ';

    const cos = Math.cos((xDirection * Math.PI) / 180);

    let previousConnection: Connection;
    let previousCell: Cell;

    const horizontalPartIntersectionsOffset = firstCellConnection.xOffset;

    const isEveryCellOnSameRow = cells.every((cell) => {
      return cell.y === firstCell.y;
    });
    const isSecondCellEmpty = cells[1].node === null;

    if (isEveryCellOnSameRow) {
      {
        const absoluteLineY =
          startPosition.y -
          SideChainConnectionBondRendererUtility.bondEndLength -
          horizontalPartIntersectionsOffset * 3;
        pathDAttributeValue +=
          SVGPathDAttributeUtility.generateAbsoluteLine(
            startPosition.x,
            absoluteLineY,
          ) + ' ';
      }
      pathDAttributeValue +=
        SideChainConnectionBondRendererUtility.generateBend(0, -1, cos, -1) +
        ' ';
    } else if (!leftDetourStart) {
      {
        const absoluteLineY =
          startPosition.y +
          SideChainConnectionBondRendererUtility.bondEndLength +
          horizontalPartIntersectionsOffset * 3;
        pathDAttributeValue +=
          SVGPathDAttributeUtility.generateAbsoluteLine(
            startPosition.x,
            absoluteLineY,
          ) + ' ';
      }
      if (
        !isStraightVerticalConnection &&
        !isSecondCellEmpty &&
        !isTwoNeighborRowsConnection
      ) {
        pathDAttributeValue +=
          SideChainConnectionBondRendererUtility.generateBend(0, 1, cos, 1) +
          ' ';
      }
    }

    if (isVerticalConnection && !isStraightVerticalConnection) {
      const direction =
        !leftDetourStart &&
        this.sideConnectionBondTurnPoint &&
        startPosition.x < this.sideConnectionBondTurnPoint
          ? 0
          : 180;
      const result =
        SideChainConnectionBondRendererUtility.calculatePathPartAndTurnPoint({
          cell: firstCell,
          connection: firstCellConnection,
          direction,
          horizontal: true,
          turnPoint: this.sideConnectionBondTurnPoint ?? 0,
          turnPointIsUsed: this.sideConnectionBondTurnPoint !== undefined,
        });
      pathDAttributeValue += result.pathPart;
      this.sideConnectionBondTurnPoint = result.turnPoint;
    }

    let maxHorizontalOffset = 0;

    cells.forEach((cell: Cell, cellIndex: number): void => {
      const cellConnection = cell.connections.find(
        (connection: Connection): boolean => {
          return connection.polymerBond === this.polymerBond;
        },
      ) as Connection;
      const isLastCell = cellIndex === cells.length - 1;
      let _xDirection = xDirection;
      if (this.sideConnectionBondTurnPoint) {
        _xDirection =
          endPosition.x < this.sideConnectionBondTurnPoint ? 180 : 0;
      }
      const maxXOffset = cell.connections.reduce(
        (max: number, connection: Connection): number => {
          return connection.isVertical || max > connection.xOffset
            ? max
            : connection.xOffset;
        },
        0,
      );

      maxHorizontalOffset = Math.max(maxHorizontalOffset, maxXOffset);

      if (isLastCell) {
        if (isStraightVerticalConnection) {
          return;
        }

        const directionObject =
          cellConnection.direction as ConnectionDirectionOfLastCell;
        const yDirection = isVerticalConnection ? 90 : directionObject.y;
        const sin = Math.sin((yDirection * Math.PI) / 180);
        const cos = Math.cos((_xDirection * Math.PI) / 180);

        if (!isEveryCellOnSameRow) {
          {
            const absoluteLineY =
              endPosition.y -
              SideChainConnectionBondRendererUtility.cellHeight / 2 -
              SideChainConnectionBondRendererUtility.smoothCornerSize -
              sin * (cellConnection.yOffset ?? 0) * 3 -
              (isTwoNeighborRowsConnection
                ? maxHorizontalOffset - cellConnection.xOffset
                : cellConnection.xOffset) *
                3;
            pathDAttributeValue +=
              SVGPathDAttributeUtility.generateVerticalAbsoluteLine(
                absoluteLineY,
              ) + ' ';
          }
          pathDAttributeValue +=
            SideChainConnectionBondRendererUtility.generateBend(
              0,
              sin,
              cos,
              1,
            ) + ' ';
        }
        pathDAttributeValue +=
          SVGPathDAttributeUtility.generateHorizontalAbsoluteLine(
            endPosition.x -
              SideChainConnectionBondRendererUtility.smoothCornerSize * cos,
          ) + ' ';
        pathDAttributeValue +=
          SideChainConnectionBondRendererUtility.generateBend(cos, 0, cos, 1) +
          ' ';
        return;
      }

      // Empty cells.
      if (cell.node === null) {
        return;
      }

      // Other cells.
      if (
        previousConnection &&
        previousConnection.direction !== cellConnection.direction
      ) {
        // TODO?: Check. I am not sure about `as ConnectionDirectionInDegrees`.
        const isHorizontal = new Set([0, 180]).has(
          previousConnection.direction as ConnectionDirectionInDegrees,
        );
        const direction = isHorizontal
          ? xDirection
          : // TODO?: Check. I am not sure about `as ConnectionDirectionInDegrees`.
            (previousConnection.direction as ConnectionDirectionInDegrees);
        const result =
          SideChainConnectionBondRendererUtility.calculatePathPartAndTurnPoint({
            cell: previousCell,
            connection: previousConnection,
            direction,
            horizontal: isHorizontal,
            turnPoint: this.sideConnectionBondTurnPoint ?? 0,
            turnPointIsUsed: this.sideConnectionBondTurnPoint !== undefined,
          });
        pathDAttributeValue += result.pathPart;
        this.sideConnectionBondTurnPoint = result.turnPoint;
      }
      previousCell = cell;
      previousConnection = cellConnection;
    });

    pathDAttributeValue +=
      SVGPathDAttributeUtility.generateAbsoluteLine(
        endPosition.x,
        endPosition.y,
      ) + ' ';

    return pathDAttributeValue;
  }

  // Choose a left or right exit for eligible Snake bonds between different rows.
  private getOuterConnectionSide(
    cells: Cell[],
    polymerBond: PolymerBond | HydrogenBond,
    monomerToChain: ChainsCollection['monomerToChain'],
  ): OuterConnectionSide | undefined {
    const { firstMonomer: startMonomer, secondMonomer: endMonomer } =
      polymerBond;
    if (
      !(provideEditorInstance().mode instanceof SnakeMode) ||
      !endMonomer ||
      cells.length < 2 ||
      // Keep same-row arches on the cell-based path.
      cells[0].y === cells.at(-1)?.y
    ) {
      return undefined;
    }

    const startChain = monomerToChain.get(startMonomer);
    const endChain = monomerToChain.get(endMonomer);

    if (!startChain || !endChain || startChain === endChain) {
      return undefined;
    }

    const startAttachmentPoint =
      startMonomer.getAttachmentPointByBond(polymerBond) ??
      startMonomer.getPotentialAttachmentPointByBond(polymerBond);
    const endAttachmentPoint =
      endMonomer.getAttachmentPointByBond(polymerBond) ??
      endMonomer.getPotentialAttachmentPointByBond(polymerBond);

    // Standalone R2–R2 pairs and eligible pairs of backbone ends share the right exit.
    const isHydrogenBond = polymerBond instanceof HydrogenBond;
    // Erasing a bond can leave its entry in the current layout matrix.
    if (isHydrogenBond && !startMonomer.hydrogenBonds.includes(polymerBond)) {
      return undefined;
    }
    const isR2ToR2 =
      startAttachmentPoint === 'R2' && endAttachmentPoint === 'R2';
    const isR2ToR3 =
      (startAttachmentPoint === 'R2' && endAttachmentPoint === 'R3') ||
      (startAttachmentPoint === 'R3' && endAttachmentPoint === 'R2');
    const hasBackboneChains = startChain.length > 1 && endChain.length > 1;

    if (
      ((isR2ToR2 && startChain.length === 1 && endChain.length === 1) ||
        (hasBackboneChains && (isR2ToR2 || isR2ToR3 || isHydrogenBond))) &&
      startChain.lastNode?.monomers.includes(startMonomer) &&
      endChain.lastNode?.monomers.includes(endMonomer)
    ) {
      return 1;
    }

    if (
      !isHydrogenBond &&
      hasBackboneChains &&
      startAttachmentPoint &&
      startAttachmentPoint === endAttachmentPoint &&
      startChain.firstNode?.monomers.includes(startMonomer) &&
      endChain.firstNode?.monomers.includes(endMonomer)
    ) {
      return -1;
    }

    return undefined;
  }

  // Find the chain start that exits left when a monomer blocks its vertical route.
  private getLeftDetourStartMonomer(
    cells: Cell[],
    firstConnection: Connection | undefined,
    monomerToChain: ChainsCollection['monomerToChain'],
  ): BaseMonomer | undefined {
    const [firstCell] = cells;
    const { firstMonomer, secondMonomer } = this.polymerBond;

    if (
      this.isHydrogenBond ||
      !secondMonomer ||
      cells.length < 3 ||
      !firstConnection?.isVertical ||
      firstCell.y === cells.at(-1)?.y ||
      !cells.some(
        (cell, index) => index > 0 && index < cells.length - 1 && cell.monomer,
      )
    ) {
      return undefined;
    }

    // Only the endpoint on the first node of the shared chain gets the left detour.
    const chain = monomerToChain.get(firstMonomer);
    const startMonomer = firstCell.node?.monomers.includes(firstMonomer)
      ? firstMonomer
      : secondMonomer;

    if (
      chain === monomerToChain.get(secondMonomer) &&
      chain?.firstNode?.monomers.includes(startMonomer)
    ) {
      return startMonomer;
    }

    return undefined;
  }

  // Cache lane assignments until routing geometry is invalidated so overlapping routes share a baseline.
  private getOuterConnectionLane(
    matrix: CanvasMatrix,
  ): OuterConnectionLane | undefined {
    let lanes = outerConnectionLanes.get(matrix);

    if (!lanes) {
      // Collect row spans and endpoint edges before assigning lanes for the whole matrix.
      const routes: SideConnectionLaneRoute[] = [];
      const { monomerToChain } = matrix;
      matrix.polymerBondToCells.forEach((cells, polymerBond) => {
        const side = this.getOuterConnectionSide(
          cells,
          polymerBond,
          monomerToChain,
        );
        const { firstMonomer, secondMonomer } = polymerBond;
        const lastCell = cells.at(-1);
        if (side === undefined || !secondMonomer || !lastCell) {
          return;
        }

        routes.push({
          id: polymerBond.id,
          side,
          start: cells[0].y,
          end: lastCell.y,
          edge: SideChainConnectionBondRendererUtility.getOutermostCoordinate(
            side,
            this.getSideAnchor(
              firstMonomer,
              Coordinates.modelToCanvas(firstMonomer.position),
              side,
            ).x,
            this.getSideAnchor(
              secondMonomer,
              Coordinates.modelToCanvas(secondMonomer.position),
              side,
            ).x,
          ),
        });
      });

      lanes =
        SideChainConnectionBondRendererUtility.assignOuterConnectionLanes(
          routes,
        );
      outerConnectionLanes.set(matrix, lanes);
    }

    return lanes.get(this.polymerBond.id);
  }

  private isPairedSingleNucleotidePhosphateConnection(
    startMonomer: BaseMonomer,
    endMonomer: BaseMonomer,
    monomerToChain: ChainsCollection['monomerToChain'],
  ): boolean {
    return (
      this.isHydrogenBond &&
      startMonomer instanceof Phosphate &&
      endMonomer instanceof Phosphate &&
      areSingleNucleotidesPairedAtBaseAndPhosphate(
        monomerToChain.get(startMonomer),
        monomerToChain.get(endMonomer),
      )
    );
  }

  private getFacingPhosphateRoute(
    startMonomer: BaseMonomer,
    endMonomer: BaseMonomer,
    startPosition: Vec2,
    endPosition: Vec2,
  ): { start: Vec2; end: Vec2; side: OuterConnectionSide } | undefined {
    const facingSide = startPosition.x <= endPosition.x ? 1 : -1;
    const facingStart = this.getSideAnchor(
      startMonomer,
      startPosition,
      facingSide,
    );
    const facingEnd = this.getSideAnchor(
      endMonomer,
      endPosition,
      facingSide === 1 ? -1 : 1,
    );
    // Both gaps must fit two corner radii so neither bend reverses into a straight segment.
    const minimumGap =
      2 * SideChainConnectionBondRendererUtility.smoothCornerSize;
    if (
      facingSide * (facingEnd.x - facingStart.x) >= minimumGap &&
      Math.abs(facingEnd.y - facingStart.y) >= minimumGap
    ) {
      return { start: facingStart, end: facingEnd, side: facingSide };
    }
    return undefined;
  }

  // Draw horizontal lead-ins and rounded bends around the assigned outer lane.
  private buildOuterConnectionPath(
    startMonomer: BaseMonomer,
    endMonomer: BaseMonomer,
    startPosition: Vec2,
    endPosition: Vec2,
    side: OuterConnectionSide,
    matrix: CanvasMatrix,
    connectAcrossColumns: boolean,
  ): string {
    if (connectAcrossColumns) {
      const facing = this.getFacingPhosphateRoute(
        startMonomer,
        endMonomer,
        startPosition,
        endPosition,
      );
      if (facing) {
        return this.buildRoundedConnectionPath(
          facing.start,
          facing.end,
          (facing.start.x + facing.end.x) / 2,
          facing.side,
          facing.side,
        );
      }
    }

    const startAnchor = this.getSideAnchor(startMonomer, startPosition, side);
    const endAnchor = this.getSideAnchor(endMonomer, endPosition, side);
    const lane = this.getOuterConnectionLane(matrix);
    const outerEdge =
      SideChainConnectionBondRendererUtility.getOutermostCoordinate(
        side,
        startAnchor.x,
        endAnchor.x,
        lane?.baseline.edge ?? startAnchor.x,
        side === -1
          ? provideEditorInstance().renderersContainer.leftmostMonomerEdge
          : -Infinity,
      );

    const margin = connectAcrossColumns
      ? PHOSPHATE_CONNECTION_MARGIN
      : OUTER_CONNECTION_BASE_OFFSET;
    const outerX =
      outerEdge +
      side * (margin + (lane?.index ?? 0) * OUTER_CONNECTION_LANE_SPACING);
    const cornerSize = SideChainConnectionBondRendererUtility.smoothCornerSize;
    if (
      connectAcrossColumns &&
      Math.abs(endAnchor.y - startAnchor.y) < 2 * cornerSize
    ) {
      return this.buildLevelPhosphateLoopPath(
        startMonomer,
        endMonomer,
        startAnchor,
        endAnchor,
        side,
        outerX,
        margin,
      );
    }

    return this.buildRoundedConnectionPath(
      startAnchor,
      endAnchor,
      outerX,
      side,
      -side,
    );
  }

  private buildLevelPhosphateLoopPath(
    startMonomer: BaseMonomer,
    endMonomer: BaseMonomer,
    startAnchor: Vec2,
    endAnchor: Vec2,
    side: OuterConnectionSide,
    outerX: number,
    margin: number,
  ): string {
    const cornerSize = SideChainConnectionBondRendererUtility.smoothCornerSize;
    // Nearly level endpoints need a full loop above them so the corners
    // cannot fold backwards into each other.
    const startsInside = side * startAnchor.x < side * endAnchor.x;
    const departure = startsInside ? startAnchor : endAnchor;
    const arrival = startsInside ? endAnchor : startAnchor;
    const arrivalMonomer = startsInside ? endMonomer : startMonomer;
    const arrivalInnerEdge = this.getSideAnchor(
      arrivalMonomer,
      arrival,
      side === 1 ? -1 : 1,
    );
    const gap = side * (arrivalInnerEdge.x - departure.x);
    // Turn inside a narrow positive gap instead of crossing the neighboring symbol.
    const radius = gap > 0 ? Math.min(cornerSize, gap / 2) : cornerSize;
    const departureX =
      gap > 0 ? departure.x + side * Math.min(margin, gap / 2) : outerX;
    const topY =
      Math.min(
        startMonomer.renderer?.scaledMonomerPosition.y ?? startAnchor.y,
        endMonomer.renderer?.scaledMonomerPosition.y ?? endAnchor.y,
      ) - margin;
    const returnX = gap > 0 ? outerX : outerX + side * 2 * radius;
    return [
      SVGPathDAttributeUtility.generateMoveTo(departure.x, departure.y),
      SVGPathDAttributeUtility.generateAbsoluteLine(
        departureX - side * radius,
        departure.y,
      ),
      SVGPathDAttributeUtility.generateQuadraticRelativeCurve(
        side * radius,
        0,
        side * radius,
        -radius,
      ),
      SVGPathDAttributeUtility.generateAbsoluteLine(departureX, topY + radius),
      SVGPathDAttributeUtility.generateQuadraticRelativeCurve(
        0,
        -radius,
        side * radius,
        -radius,
      ),
      SVGPathDAttributeUtility.generateAbsoluteLine(
        returnX - side * radius,
        topY,
      ),
      SVGPathDAttributeUtility.generateQuadraticRelativeCurve(
        side * radius,
        0,
        side * radius,
        radius,
      ),
      SVGPathDAttributeUtility.generateAbsoluteLine(
        returnX,
        arrival.y - radius,
      ),
      SVGPathDAttributeUtility.generateQuadraticRelativeCurve(
        0,
        radius,
        -side * radius,
        radius,
      ),
      SVGPathDAttributeUtility.generateAbsoluteLine(arrival.x, arrival.y),
    ].join(' ');
  }

  private buildRoundedConnectionPath(
    startAnchor: Vec2,
    endAnchor: Vec2,
    turnX: number,
    startDirection: number,
    endDirection: number,
  ): string {
    // Stop the straight segments one corner radius before each turn.
    const cornerSize = SideChainConnectionBondRendererUtility.smoothCornerSize;
    const verticalDirection = endAnchor.y > startAnchor.y ? 1 : -1;

    return [
      SVGPathDAttributeUtility.generateMoveTo(startAnchor.x, startAnchor.y),
      SVGPathDAttributeUtility.generateAbsoluteLine(
        turnX - startDirection * cornerSize,
        startAnchor.y,
      ),
      SideChainConnectionBondRendererUtility.generateBend(
        startDirection,
        0,
        startDirection,
        verticalDirection,
      ),
      SVGPathDAttributeUtility.generateAbsoluteLine(
        turnX,
        endAnchor.y - verticalDirection * cornerSize,
      ),
      SideChainConnectionBondRendererUtility.generateBend(
        0,
        verticalDirection,
        endDirection,
        verticalDirection,
      ),
      SVGPathDAttributeUtility.generateAbsoluteLine(endAnchor.x, endAnchor.y),
    ].join(' ');
  }

  // Anchor the bond halfway up the requested monomer edge, using the bond endpoint as a fallback.
  private getSideAnchor(
    monomer: BaseMonomer,
    fallback: Vec2,
    side: OuterConnectionSide,
  ): Vec2 {
    const renderer = monomer.renderer;

    if (!renderer) {
      return fallback;
    }

    // The scaled position is the top-left corner of the rendered monomer.
    return new Vec2(
      renderer.scaledMonomerPosition.x +
        (side === 1 ? renderer.monomerSize.width : 0),
      renderer.center.y,
    );
  }

  private appendSideConnectionPath(
    rootElement: D3SvgElementSelection<SVGGElement, void>,
    pathDAttributeValue: string,
  ) {
    this.bodyElement = rootElement
      .append('path')
      .datum(this)
      .attr('class', `${SIDE_CONNECTION_BODY_ELEMENT_CLASS}`)
      .attr(
        'stroke',
        this.isHydrogenBond || this.isSideChainLikeBackbone
          ? '#333333'
          : '#43B5C0',
      )
      .attr('stroke-width', 1)
      .attr('d', pathDAttributeValue)
      .attr('fill', 'none')
      .attr('stroke-dasharray', this.isHydrogenBond ? '2' : '0')
      .attr('pointer-events', 'all')
      .attr('data-testid', 'bond')
      .attr('data-bondtype', this.isHydrogenBond ? 'hydrogen' : 'covalent')
      .attr('data-bondid', this.polymerBond.id)
      .attr('data-frommonomerid', this.polymerBond.firstMonomer.id)
      .attr('data-tomonomerid', this.polymerBond.secondMonomer?.id ?? null);

    if (!this.isHydrogenBond && this.bodyElement) {
      this.bodyElement
        .attr(
          'data-fromattachmentpoint',
          this.polymerBond.firstMonomer.getAttachmentPointByBond(
            this.polymerBond,
          ) ?? '',
        )
        .attr(
          'data-toattachmentpoint',
          this.polymerBond.secondMonomer?.getAttachmentPointByBond(
            this.polymerBond,
          ) ?? '',
        );
    }

    this.path = pathDAttributeValue;

    return this.bodyElement;
  }

  private getMonomerWidth(): number {
    return this.polymerBond.firstMonomer.renderer?.monomerSize.width ?? 0;
  }

  private getMonomerHeight(): number {
    return this.polymerBond.firstMonomer.renderer?.monomerSize.height ?? 0;
  }

  private get isSideChainLikeBackbone() {
    return (
      !this.polymerBond.isSideChainConnection &&
      this.polymerBond.isOverlappedByMonomer
    );
  }

  private updateSnakeBondPath(
    _startPosition: Vec2,
    _endPosition: Vec2,
    shouldRecheckAttachmentPoint = true,
  ): void {
    const isR1TheCurrentAttachmentPointOfFirstMonomer =
      this.polymerBond.firstMonomer.getAttachmentPointByBond(
        this.polymerBond,
      ) === 'R1' ||
      this.polymerBond.firstMonomer.getPotentialAttachmentPointByBond(
        this.polymerBond,
      ) === 'R1';
    const isAntisense = this.polymerBond.firstMonomer.monomerItem.isAntisense;
    const startPosition = isAntisense ? _endPosition : _startPosition;
    const endPosition = isAntisense ? _startPosition : _endPosition;
    const distanceY = Math.abs(endPosition.y - startPosition.y);
    let verticalLineLength = distanceY - SnakeLayoutCellWidth / 2 - 5;

    if (isAntisense) {
      verticalLineLength = RNA_ANTISENSE_CHAIN_VERTICAL_LINE_LENGTH;
    } else if (
      this.polymerBond.firstMonomer.monomerItem.isSense &&
      this.polymerBond.hasAntisenseInRow
    ) {
      verticalLineLength = RNA_SENSE_CHAIN_VERTICAL_LINE_LENGTH;
    }

    if (this.isSecondMonomerBottomRight(startPosition, endPosition)) {
      if (
        isR1TheCurrentAttachmentPointOfFirstMonomer &&
        shouldRecheckAttachmentPoint
      ) {
        this.updateSnakeBondPath(endPosition, startPosition, false);
        return;
      }
      this.addLine(
        LineDirection.Horizontal,
        LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth() / 2,
        startPosition,
      );
      this.path += generateCornerFromLeftToBottom();
      this.addLine(
        LineDirection.Vertical,
        endPosition.y - startPosition.y - DOUBLE_CORNER_LENGTH,
      );
      this.path += generateCornerFromTopToRight();
      this.addLine(
        LineDirection.Horizontal,
        endPosition.x -
          startPosition.x -
          DOUBLE_CORNER_LENGTH -
          LINE_FROM_MONOMER_LENGTH -
          this.getMonomerWidth() / 2,
      );
    } else if (this.isSecondMonomerTopRight(startPosition, endPosition)) {
      if (
        isR1TheCurrentAttachmentPointOfFirstMonomer &&
        shouldRecheckAttachmentPoint
      ) {
        this.updateSnakeBondPath(endPosition, startPosition, false);
        return;
      }
      this.addLine(
        LineDirection.Horizontal,
        LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth() / 2,
        startPosition,
      );
      this.path += generateCornerFromLeftToTop();
      this.addLine(
        LineDirection.Vertical,
        endPosition.y -
          startPosition.y -
          DOUBLE_CORNER_LENGTH +
          this.getMonomerHeight() / 2,
      );
      this.path += generateCornerFromBottomToRight();
      this.addLine(
        LineDirection.Horizontal,
        endPosition.x -
          startPosition.x -
          DOUBLE_CORNER_LENGTH -
          LINE_FROM_MONOMER_LENGTH -
          this.getMonomerWidth() / 2,
      );
    } else if (this.isSecondMonomerBottomLeft(startPosition, endPosition)) {
      if (
        isR1TheCurrentAttachmentPointOfFirstMonomer &&
        shouldRecheckAttachmentPoint
      ) {
        this.updateSnakeBondPath(endPosition, startPosition, false);
        return;
      }
      this.addLine(
        LineDirection.Horizontal,
        LINE_FROM_MONOMER_LENGTH -
          (this.polymerBond.firstMonomer.monomerItem.isAntisense ? 10 : 0) +
          this.getMonomerWidth() / 2,
        startPosition,
      );
      this.path += generateCornerFromLeftToBottom();

      this.addLine(LineDirection.Vertical, verticalLineLength);
      this.path += generateCornerFromTopToLeft();
      this.addLine(
        LineDirection.Horizontal,
        -(
          startPosition.x -
          (this.polymerBond.nextRowPositionX ?? endPosition.x) +
          LINE_FROM_MONOMER_LENGTH * 2 +
          this.getMonomerWidth()
        ),
      );
      this.path += generateCornerFromRightToBottom();
      this.addLine(
        LineDirection.Vertical,
        endPosition.y -
          startPosition.y -
          CORNER_LENGTH * 4 -
          verticalLineLength,
      );
      this.path += generateCornerFromTopToRight();
      this.addLine(
        LineDirection.Horizontal,
        this.polymerBond.nextRowPositionX
          ? endPosition.x -
              this.polymerBond.nextRowPositionX +
              this.getMonomerWidth()
          : LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth() / 2,
      );
    } else if (this.isSecondMonomerTopLeft(startPosition, endPosition)) {
      if (
        isR1TheCurrentAttachmentPointOfFirstMonomer &&
        shouldRecheckAttachmentPoint
      ) {
        this.updateSnakeBondPath(endPosition, startPosition, false);
        return;
      }
      this.addLine(
        LineDirection.Horizontal,
        LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth() / 2,
        startPosition,
      );
      this.path += generateCornerFromLeftToBottom();
      this.addLine(LineDirection.Vertical, this.getMonomerHeight());
      this.path += generateCornerFromTopToLeft();
      this.addLine(
        LineDirection.Horizontal,
        -(
          startPosition.x -
          endPosition.x +
          LINE_FROM_MONOMER_LENGTH * 2 +
          this.getMonomerWidth()
        ),
      );

      this.path += generateCornerFromRightToTop();
      this.addLine(
        LineDirection.Vertical,
        endPosition.y - startPosition.y - this.getMonomerHeight(),
      );
      this.path += generateCornerFromBottomToRight();
      this.addLine(
        LineDirection.Horizontal,
        LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth() / 2,
      );
    } else if (this.isSecondMonomerLeft(startPosition, endPosition)) {
      if (
        isR1TheCurrentAttachmentPointOfFirstMonomer &&
        shouldRecheckAttachmentPoint
      ) {
        this.updateSnakeBondPath(endPosition, startPosition, false);
        return;
      }
      this.addLine(
        LineDirection.Horizontal,
        LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth() / 2,
        startPosition,
      );
      this.path += generateCornerFromLeftToBottom();
      this.addLine(
        LineDirection.Vertical,
        endPosition.y - startPosition.y + this.getMonomerHeight(),
      );
      this.path += generateCornerFromTopToLeft();
      this.addLine(
        LineDirection.Horizontal,
        -(
          startPosition.x -
          endPosition.x +
          LINE_FROM_MONOMER_LENGTH * 2 +
          this.getMonomerWidth()
        ),
      );

      this.path += generateCornerFromRightToTop();
      this.addLine(LineDirection.Vertical, -this.getMonomerHeight());
      this.path += generateCornerFromBottomToRight();
      this.addLine(
        LineDirection.Horizontal,
        LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth() / 2,
      );
    } else {
      this.addRandomLine(startPosition, endPosition);
    }
  }

  private isSecondMonomerTopRight(
    startPosition: Vec2,
    endPosition: Vec2,
  ): boolean {
    return (
      startPosition.y - endPosition.y > DOUBLE_CORNER_LENGTH &&
      endPosition.x - startPosition.x >
        DOUBLE_CORNER_LENGTH + LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth()
    );
  }

  private isSecondMonomerBottomRight(
    startPosition: Vec2,
    endPosition: Vec2,
  ): boolean {
    return (
      endPosition.y - startPosition.y > DOUBLE_CORNER_LENGTH &&
      endPosition.x - startPosition.x >
        DOUBLE_CORNER_LENGTH + LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth()
    );
  }

  private isSecondMonomerBottomLeft(
    startPosition: Vec2,
    endPosition: Vec2,
  ): boolean {
    return (
      endPosition.y - startPosition.y >=
        2 * (VERTICAL_LINE_LENGTH + DOUBLE_CORNER_LENGTH) &&
      endPosition.x - startPosition.x <=
        DOUBLE_CORNER_LENGTH + LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth()
    );
  }

  private isSecondMonomerTopLeft(
    startPosition: Vec2,
    endPosition: Vec2,
  ): boolean {
    return (
      startPosition.y - endPosition.y > 0 &&
      endPosition.x - startPosition.x <=
        DOUBLE_CORNER_LENGTH + LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth()
    );
  }

  private isSecondMonomerLeft(startPosition: Vec2, endPosition: Vec2): boolean {
    return (
      startPosition.y - endPosition.y < 0 &&
      startPosition.y - endPosition.y >
        -2 * (VERTICAL_LINE_LENGTH + DOUBLE_CORNER_LENGTH) &&
      endPosition.x - startPosition.x <=
        DOUBLE_CORNER_LENGTH + LINE_FROM_MONOMER_LENGTH + this.getMonomerWidth()
    );
  }

  private addLine(
    lineDirection: LineDirection,
    length: number,
    startPosition?: Vec2,
  ): void {
    const start = startPosition
      ? SVGPathDAttributeUtility.generateMoveTo(
          Math.round(startPosition.x),
          Math.round(startPosition.y),
        )
      : this.path;
    const line =
      lineDirection === LineDirection.Horizontal
        ? `l${length}, 0`
        : `l 0, ${length}`;
    this.path = `${start} ${line}`;
  }

  private addRandomLine(startPosition: Vec2, endPosition: Vec2): void {
    const start = SVGPathDAttributeUtility.generateMoveTo(
      Math.round(startPosition.x),
      Math.round(startPosition.y),
    );
    const line = SVGPathDAttributeUtility.generateAbsoluteLine(
      Math.round(endPosition.x),
      Math.round(endPosition.y),
    );
    this.path = `${start} ${line}`;
  }

  // TODO: Specify the types.
  public appendBondGraph(rootElement) {
    const bodyElement = rootElement
      .append('line')
      .attr('stroke', this.polymerBond.finished ? '#333333' : '#0097A8')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', this.isHydrogenBond ? '2' : '0')
      .attr('class', 'selection-area')
      .attr('x1', this.scaledPosition.startPosition.x)
      .attr('y1', this.scaledPosition.startPosition.y)
      .attr('x2', this.scaledPosition.endPosition.x)
      .attr('y2', this.scaledPosition.endPosition.y)
      .attr('pointer-events', this.polymerBond.finished ? 'stroke' : 'none')
      .attr('data-testid', 'bond')
      .attr('data-bondtype', this.isHydrogenBond ? 'hydrogen' : 'covalent')
      .attr('data-bondid', this.polymerBond.id)
      .attr('data-frommonomerid', this.polymerBond.firstMonomer.id)
      .attr('data-tomonomerid', this.polymerBond.secondMonomer?.id);
    this.bodyElement = bodyElement;

    if (!this.isHydrogenBond && bodyElement) {
      bodyElement
        .attr(
          'data-fromattachmentpoint',
          this.polymerBond.firstMonomer.getAttachmentPointByBond(
            this.polymerBond,
          ) ?? '',
        )
        .attr(
          'data-toattachmentpoint',
          this.polymerBond.secondMonomer?.getAttachmentPointByBond(
            this.polymerBond,
          ) ?? '',
        );
    }

    return this.bodyElement;
  }

  // TODO: Specify the types.
  private appendRootElement() {
    return this.canvas
      .insert('g', `.monomer`)
      .data([this])
      .on('mouseover', (event) => {
        this.editorEvents.mouseOverPolymerBond.dispatch(event);
        this.editorEvents.mouseOverDrawingEntity.dispatch(event);
      })
      .on('mousemove', (event) => {
        this.editorEvents.mouseOnMovePolymerBond.dispatch(event);
      })
      .on('mouseout', (event) => {
        this.editorEvents.mouseLeavePolymerBond.dispatch(event);
        this.editorEvents.mouseLeaveDrawingEntity.dispatch(event);
      })
      .attr(
        'pointer-events',
        this.polymerBond.finished ? 'stroke' : 'none',
      ) as never as D3SvgElementSelection<SVGGElement, void>;
  }

  public show(_theme?: unknown, shouldForce = false): void {
    if (shouldForce) {
      this.sideConnectionBondTurnPoint = undefined;
    }
    this.rootElement = this.rootElement ?? this.appendRootElement();
    this.appendBond(this.rootElement);
    this.appendHoverAreaElement();
    this.drawSelection();
  }

  private get isSideConnectionBondDrawn() {
    return (
      (this.polymerBond.isSideChainConnection ||
        this.isSideChainLikeBackbone) &&
      this.path
    );
  }

  public drawSelection(): void {
    if (this.polymerBond.selected) {
      this.selectionElement?.remove();
      if (
        (this.isSnakeBond && !this.polymerBond.isHorizontal) ||
        this.isSideConnectionBondDrawn
      ) {
        this.selectionElement = this.rootElement
          ?.insert('path', ':first-child')
          .attr('stroke', SELECTION_COLOR)
          .attr('stroke-width', 2)
          .attr('fill-opacity', 0)
          .attr('d', this.path)
          .attr('class', 'dynamic-element');
      } else {
        this.selectionElement = this.rootElement
          ?.insert('line', ':first-child')
          .attr('stroke', SELECTION_COLOR)
          .attr('x1', this.scaledPosition.startPosition.x)
          .attr('y1', this.scaledPosition.startPosition.y)
          .attr('x2', this.scaledPosition.endPosition.x)
          .attr('y2', this.scaledPosition.endPosition.y)
          .attr('stroke-width', '5')
          .attr('class', 'dynamic-element');
      }
    } else {
      this.selectionElement?.remove();
    }
  }

  public moveEnd(): void {
    if (
      this.isSnakeBond &&
      !this.polymerBond.isHorizontal &&
      this.polymerBond.finished
    ) {
      this.moveSnakeBondEnd();
    } else {
      this.moveGraphBondEnd();
    }
  }

  private moveSnakeBond(): void {
    const startPosition = this.scaledPosition.startPosition;
    const endPosition = this.scaledPosition.endPosition;
    this.updateSnakeBondPath(startPosition, endPosition);

    assert(this.bodyElement);
    assert(this.hoverAreaElement);
    this.bodyElement.attr('d', this.path);

    this.hoverAreaElement.attr('d', this.path);
    this.selectionElement?.attr('d', this.path);
  }

  private moveSnakeBondEnd(): void {
    this.moveSnakeBond();
  }

  private moveGraphBondEnd(): void {
    assert(this.bodyElement);
    assert(this.hoverLineAreaElement);
    this.bodyElement.attr('x2', this.scaledPosition.endPosition.x);
    this.bodyElement.attr('y2', this.scaledPosition.endPosition.y);

    this.hoverLineAreaElement
      .attr('x2', this.scaledPosition.endPosition.x)
      .attr('y2', this.scaledPosition.endPosition.y);

    this.hoverCircleAreaElement
      ?.attr('cx', this.scaledPosition.endPosition.x)
      .attr('cy', this.scaledPosition.endPosition.y);

    this.selectionElement
      ?.attr('x2', this.scaledPosition.endPosition.x)
      ?.attr('y2', this.scaledPosition.endPosition.y);
  }

  public moveStart(): void {
    if (this.isSnakeBond && !this.polymerBond.isHorizontal) {
      this.moveSnakeBondStart();
    } else {
      this.moveGraphBondStart();
    }
  }

  private moveSnakeBondStart(): void {
    this.moveSnakeBond();
  }

  private moveGraphBondStart(): void {
    assert(this.bodyElement);
    assert(this.hoverLineAreaElement);
    this.bodyElement.attr('x1', this.scaledPosition.startPosition.x);
    this.bodyElement.attr('y1', this.scaledPosition.startPosition.y);

    this.hoverLineAreaElement
      .attr('x1', this.scaledPosition.startPosition.x)
      .attr('y1', this.scaledPosition.startPosition.y);

    this.selectionElement
      ?.attr('x1', this.scaledPosition.startPosition.x)
      ?.attr('y1', this.scaledPosition.startPosition.y);
  }

  protected appendHoverAreaElement(): void {
    if (
      (this.isSnakeBond && !this.polymerBond.isHorizontal) ||
      this.isSideConnectionBondDrawn
    ) {
      this.hoverAreaElement = this.rootElement
        ?.append('path')
        .attr('stroke', 'transparent')
        .attr('d', this.path)
        .attr('fill-opacity', 0)
        .attr('stroke-width', '5');
    } else {
      this.hoverLineAreaElement = this.rootElement
        ?.append('line')
        .attr('stroke', 'transparent')
        .attr('x1', this.scaledPosition.startPosition.x)
        .attr('y1', this.scaledPosition.startPosition.y)
        .attr('x2', this.scaledPosition.endPosition.x)
        .attr('y2', this.scaledPosition.endPosition.y)
        .attr('stroke-width', '10');
      this.hoverAreaElement = this.hoverLineAreaElement;

      this.hoverCircleAreaElement = this.rootElement
        ?.append('circle')
        .attr('cursor', 'pointer')
        .attr('r', '1')
        .attr('fill', 'transparent')
        .attr('pointer-events', 'none')
        .attr('stroke-width', '10')
        .attr('cx', this.scaledPosition.endPosition.x)
        .attr('cy', this.scaledPosition.endPosition.y);
    }
  }

  private updateAllSideConnectionBondsColor(
    getColor: (renderer: SnakeModePolymerBondRenderer) => string,
  ): void {
    const editor = provideEditorInstance();
    const allSideConnectionBondsBodyElements = editor.canvas.querySelectorAll(
      `.${SIDE_CONNECTION_BODY_ELEMENT_CLASS}`,
    );

    [...allSideConnectionBondsBodyElements].forEach((bondBodyElement) => {
      const renderer = bondBodyElement.__data__ as SnakeModePolymerBondRenderer;
      bondBodyElement.setAttribute('stroke', getColor(renderer));
    });
  }

  public appendHover(): void {
    assert(this.bodyElement);

    if (this.polymerBond.isSideChainConnection) {
      this.updateAllSideConnectionBondsColor((renderer) =>
        renderer.isHydrogenBond ? 'lightgrey' : '#C0E2E6',
      );
    }

    this.bodyElement.attr('stroke', '#0097A8');
    this.bodyElement.attr('pointer-events', 'none');

    if (this.polymerBond.selected && this.selectionElement) {
      this.selectionElement.attr('stroke', SELECTION_HOVERED_COLOR);
    }
  }

  // TODO: Specify the types.
  public removeHover() {
    assert(this.bodyElement);
    assert(this.hoverAreaElement);

    if (this.polymerBond.isSideChainConnection) {
      this.updateAllSideConnectionBondsColor((renderer) =>
        renderer.polymerBond.isSideChainConnection && !renderer.isHydrogenBond
          ? '#43B5C0'
          : '#333333',
      );
    }

    this.bodyElement.attr(
      'stroke',
      this.polymerBond.isSideChainConnection && !this.isHydrogenBond
        ? '#43B5C0'
        : '#333333',
    );
    this.bodyElement.attr('pointer-events', 'stroke');

    if (this.polymerBond.selected && this.selectionElement) {
      this.selectionElement.attr('stroke', SELECTION_COLOR);
    }

    return this.hoverAreaElement.attr('stroke', 'transparent');
  }

  private calculateIsSnakeBond(): void {
    if (this.polymerBond.isSideChainConnection) {
      this.isSnakeBond = false;
      return;
    }

    if (
      getSugarFromRnaBase(this.polymerBond.firstMonomer) ||
      getSugarFromRnaBase(this.polymerBond.secondMonomer)
    ) {
      this.isSnakeBond = false;
      return;
    }

    this.isSnakeBond = true;
  }

  public remove(): void {
    // Check the SVG element's class directly instead of this.polymerBond.isSideChainConnection
    // because by the time remove() is called, the attachment points in the model may already be
    // destroyed, causing isSideChainConnection to return false even though the bond was rendered
    // as a side-chain connection
    const isSideChainConnection = this.bodyElement
      ?.attr('class')
      ?.includes(SIDE_CONNECTION_BODY_ELEMENT_CLASS);

    super.remove();
    if (this.polymerBond.hovered) {
      this.editorEvents.mouseLeaveMonomer.dispatch();
    }

    // After a side-chain bond is removed, set all remaining side-chain bonds to the default color (#43B5C0)
    if (isSideChainConnection) {
      this.updateAllSideConnectionBondsColor((renderer) =>
        renderer.polymerBond.isSideChainConnection && !renderer.isHydrogenBond
          ? '#43B5C0'
          : '#333333',
      );
    }
  }
}
