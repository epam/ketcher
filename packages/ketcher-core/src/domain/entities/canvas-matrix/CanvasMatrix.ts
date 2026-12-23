import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { Chain } from 'domain/entities/monomer-chains/Chain';
import type { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import { Matrix } from 'domain/entities/canvas-matrix/Matrix';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import { Cell } from 'domain/entities/canvas-matrix/Cell';
import {
  planSideChainRoutes,
  type SideChainRoutePlan,
} from 'domain/entities/canvas-matrix/sideChainRoutePlanner';

interface MatrixConfig {
  initialMatrix: Matrix<Cell>;
}

export class CanvasMatrix {
  private readonly matrix: Matrix<Cell>;
  private readonly initialMatrixWidth: number;
  private readonly monomerToCell: Map<BaseMonomer, Cell> = new Map();
  private readonly rowGapMaxLanes: Map<number, number>;
  public readonly monomerToChain: Map<BaseMonomer, Chain>;
  public readonly polymerBondToRoutePlan: Map<PolymerBond, SideChainRoutePlan> =
    new Map();

  constructor(
    public chainsCollection: ChainsCollection,
    private readonly matrixConfig: MatrixConfig = {
      initialMatrix: new Matrix<Cell>(),
    },
  ) {
    this.matrix = new Matrix<Cell>();
    this.initialMatrixWidth = this.matrixConfig.initialMatrix.width;
    this.monomerToChain = chainsCollection.monomerToChain;
    this.rowGapMaxLanes = new Map();
    this.fillCells();
  }

  public getMaxLanesForRowGap(rowIndex: number): number {
    return this.rowGapMaxLanes.get(rowIndex) ?? 0;
  }

  public getColumnMonomer(
    column: number,
    excludedMonomers?: readonly BaseMonomer[],
  ): BaseMonomer | undefined {
    let firstOccupied: BaseMonomer | undefined;
    for (let row = 0; row < this.matrix.height; row++) {
      const monomer = this.matrix.get(row, column)?.monomer;
      if (!monomer) {
        continue;
      }
      firstOccupied ??= monomer;
      if (!excludedMonomers?.includes(monomer)) {
        return monomer;
      }
    }
    return firstOccupied;
  }

  public getRowMonomer(
    row: number,
    excludedMonomers?: readonly BaseMonomer[],
  ): BaseMonomer | undefined {
    let firstOccupied: BaseMonomer | undefined;
    for (let column = 0; column < this.initialMatrixWidth; column++) {
      const monomer = this.matrix.get(row, column)?.monomer;
      if (!monomer) {
        continue;
      }
      firstOccupied ??= monomer;
      if (!excludedMonomers?.includes(monomer)) {
        return monomer;
      }
    }
    return firstOccupied;
  }

  private fillCells() {
    // create matrix by initial matrix filling empty cells
    for (
      let rowNumber = 0;
      rowNumber < this.matrixConfig.initialMatrix.height;
      rowNumber++
    ) {
      for (
        let columnNumber = 0;
        columnNumber < this.initialMatrixWidth;
        columnNumber++
      ) {
        const initialMatrixCell = this.matrixConfig.initialMatrix.get(
          rowNumber,
          columnNumber,
        );

        if (!initialMatrixCell) {
          this.matrix.set(
            rowNumber,
            columnNumber,
            new Cell(null, [], columnNumber, rowNumber),
          );

          continue;
        }

        const cell = new Cell(
          initialMatrixCell.node,
          [],
          columnNumber,
          rowNumber,
          initialMatrixCell.monomer,
        );

        this.matrix.set(rowNumber, columnNumber, cell);

        if (initialMatrixCell.monomer) {
          this.monomerToCell.set(initialMatrixCell.monomer, cell);
        }
      }
    }

    const { polymerBondToRoutePlan, rowGapMaxLanes } = planSideChainRoutes(
      this.matrix,
      this.monomerToCell,
    );
    polymerBondToRoutePlan.forEach((plan, bond) => {
      this.polymerBondToRoutePlan.set(bond, plan);
    });
    rowGapMaxLanes.forEach((maxLanes, rowIndex) => {
      this.rowGapMaxLanes.set(rowIndex, maxLanes);
    });
  }
}
