import type {
  BaseMonomerRenderer,
  BaseSequenceItemRenderer,
} from 'application/render';
import { SVGPathDAttributeUtility } from 'application/render/renderers/PolymerBondRenderer/SVGPathDAttributeUtility';
import { SnakeLayoutCellWidth } from 'domain/constants';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { Cell } from 'domain/entities/canvas-matrix/Cell';
import type {
  Connection,
  ConnectionDirectionInDegrees,
} from 'domain/entities/canvas-matrix/Connection';

interface CalculatePathPartAndTurnPointParameter {
  readonly cell: Cell;
  readonly connection: Connection;
  readonly direction: ConnectionDirectionInDegrees;
  readonly horizontal: boolean;
  readonly turnPoint: number;
  readonly turnPointIsUsed: boolean;
  readonly bendYDirection: -1 | 1;
  readonly currentY: number;
}

interface CalculatePathPartAndTurnPointResult {
  readonly pathPart: string;
  readonly turnPoint: number;
  readonly endY: number;
}

export class SideChainConnectionBondRendererUtility {
  public static readonly bondEndLength = 15;
  public static readonly cellHeight = 40;
  public static readonly smoothCornerSize = 5;

  public static calculatePathPartAndTurnPoint({
    cell,
    connection,
    direction,
    horizontal: isHorizontal,
    turnPoint,
    turnPointIsUsed: isTurnPointUsed,
    bendYDirection,
    currentY,
  }: CalculatePathPartAndTurnPointParameter): CalculatePathPartAndTurnPointResult {
    const sin = Math.sin((direction * Math.PI) / 180);
    const cos = Math.cos((direction * Math.PI) / 180);
    const xOffset = (SnakeLayoutCellWidth / 2) * cos;
    const yOffset = (this.cellHeight / 2) * sin;
    const maxXOffset = cell.connections.reduce(
      (max: number, connection: Connection): number => {
        return Math.max(max, connection.xOffset);
      },
      0,
    );
    const maxYOffset = cell.connections.reduce(
      (max: number, connection: Connection): number => {
        const connectionYOffset = connection.yOffset || 0;
        return Math.max(max, connectionYOffset);
      },
      0,
    );

    let endOfPathPart: number;
    if (isHorizontal && isTurnPointUsed) {
      endOfPathPart = turnPoint;
    } else {
      const { monomerSize, scaledMonomerPosition } = (
        cell.monomer as BaseMonomer
      ).renderer as BaseMonomerRenderer | BaseSequenceItemRenderer;
      endOfPathPart = isHorizontal
        ? scaledMonomerPosition.x + monomerSize.width / 2 + xOffset
        : scaledMonomerPosition.y + monomerSize.height / 2 + yOffset;
    }

    const turnPointInternal = endOfPathPart;

    if (isHorizontal) {
      // Vertical connections reserve their lane to the left of the routing cell.
      // Dragging an endpoint can reverse the bend into that lane.
      const laneDirection = connection.isVertical ? -1 : cos;
      endOfPathPart +=
        -(connection.yOffset || 0) * 3 +
        laneDirection * (maxXOffset + 1 - connection.xOffset) * 3 +
        (maxYOffset + 1) * 3;
    }
    let pathPart = '';
    let bendY = bendYDirection;
    let endY = currentY;
    if (isHorizontal) {
      const absoluteLineX = endOfPathPart - this.smoothCornerSize * cos;
      pathPart +=
        SVGPathDAttributeUtility.generateHorizontalAbsoluteLine(absoluteLineX) +
        ' ';
    } else {
      const absoluteLineY = endOfPathPart - this.smoothCornerSize * cos;
      pathPart +=
        SVGPathDAttributeUtility.generateVerticalAbsoluteLine(absoluteLineY) +
        ' ';
      bendY = absoluteLineY < currentY ? -1 : 1;
      endY = absoluteLineY;
    }
    pathPart +=
      this.generateBend(cos, isHorizontal ? sin : bendY, cos, bendY) + ' ';
    endY += this.smoothCornerSize * bendY;

    return {
      pathPart,
      turnPoint: turnPointInternal,
      endY,
    };
  }

  // TODO: Can we use `-1 | 0 | 1` instead of `number`?
  public static generateBend(
    dx1: number,
    dy1: number,
    dx: number,
    dy: -1 | 1,
  ): string {
    const size = this.smoothCornerSize;
    return SVGPathDAttributeUtility.generateQuadraticRelativeCurve(
      size * dx1,
      size * dy1,
      size * dx,
      size * dy,
    );
  }
}
