import { Peptide } from 'domain/entities/Peptide';
import { PolymerBond } from 'domain/entities/PolymerBond';
import { Struct } from 'domain/entities/struct';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { SubChainNode } from 'domain/entities/monomer-chains/types';
import { KetMonomerClass } from 'domain/constants/monomers';
import type { MonomerItemType } from 'domain/types';
import { AttachmentPointName } from 'domain/types';
import { Vec2 } from 'domain/entities/vec2';
import { Cell } from '../Cell';
import { CanvasMatrix } from '../CanvasMatrix';
import { Matrix } from '../Matrix';
import { planSideChainRoutes } from '../sideChainRoutePlanner';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';

const monomerItem: MonomerItemType = {
  favorite: false,
  label: 'Abc',
  props: {
    BranchMonomer: '',
    MonomerCaps: {},
    MonomerCode: '',
    MonomerName: '',
    MonomerType: 'PEPTIDE',
    MonomerClass: KetMonomerClass.AminoAcid,
    Name: '',
    MonomerNaturalAnalogCode: 'A',
  },
  struct: new Struct(),
};

function makeMonomer(): BaseMonomer {
  return new Peptide(monomerItem);
}

function makeSideBond(a: BaseMonomer, b: BaseMonomer): PolymerBond {
  const bond = new PolymerBond(a, b);
  a.setBond(AttachmentPointName.R3, bond);
  b.setBond(AttachmentPointName.R3, bond);
  return bond;
}

interface PlacedMonomer {
  monomer: BaseMonomer;
  x: number;
  y: number;
}

function buildMatrix(placed: PlacedMonomer[], node?: SubChainNode) {
  const matrix = new Matrix<Cell>();
  const monomerToCell = new Map<BaseMonomer, Cell>();
  placed.forEach(({ monomer, x, y }) => {
    const cell = new Cell(node ?? null, [], x, y, monomer);
    // Matrix indices are (row, col) === (y, x).
    matrix.set(y, x, cell);
    monomerToCell.set(monomer, cell);
  });
  return { matrix, monomerToCell };
}

describe('planSideChainRoutes', () => {
  it('classifies a same-row bond with an above-row corridor lane', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    const bond = makeSideBond(a, b);
    const { matrix, monomerToCell } = buildMatrix([
      { monomer: a, x: 0, y: 1 },
      { monomer: b, x: 2, y: 1 },
    ]);

    const { polymerBondToRoutePlan } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );
    const plan = polymerBondToRoutePlan.get(bond);

    expect(plan?.kind).toBe('same-row');
    expect(plan?.startMonomer).toBe(a);
    expect(plan?.endMonomer).toBe(b);
    expect(plan?.topHorizontalLane?.corridorKey).toBe('above:1');
    expect(plan?.topHorizontalLane?.laneIndex).toBe(0);
  });

  it('classifies an unblocked same-column bond as straight-vertical', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    const bond = makeSideBond(a, b);
    const { matrix, monomerToCell } = buildMatrix([
      { monomer: a, x: 1, y: 0 },
      { monomer: b, x: 1, y: 3 },
    ]);

    const { polymerBondToRoutePlan } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );
    const plan = polymerBondToRoutePlan.get(bond);

    expect(plan?.kind).toBe('straight-vertical');
    expect(plan?.verticalLane).toBeUndefined();
    expect(plan?.topHorizontalLane).toBeUndefined();
  });

  it('detours a blocked same-column bond to the left of the column', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    const blocker = makeMonomer();
    const bond = makeSideBond(a, b);
    const { matrix, monomerToCell } = buildMatrix([
      { monomer: a, x: 1, y: 0 },
      { monomer: blocker, x: 1, y: 1 },
      { monomer: b, x: 1, y: 2 },
    ]);

    const { polymerBondToRoutePlan } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );
    const plan = polymerBondToRoutePlan.get(bond);

    expect(plan?.kind).toBe('between-rows');
    expect(plan?.verticalCorridorColumn).toBe(1);
    expect(plan?.verticalLaneDirection).toBe(-1);
    expect(plan?.verticalLane?.corridorKey).toBe('gap-v:0');
    expect(plan?.topHorizontalLane?.corridorKey).toBe('gap-h:0');
    expect(plan?.bottomHorizontalLane?.corridorKey).toBe('gap-h:1');
  });

  it('classifies a neighbor-row diagonal bond on the single gap corridor', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    const bond = makeSideBond(a, b);
    const { matrix, monomerToCell } = buildMatrix([
      { monomer: a, x: 0, y: 0 },
      { monomer: b, x: 2, y: 1 },
    ]);

    const { polymerBondToRoutePlan, rowGapMaxLanes } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );
    const plan = polymerBondToRoutePlan.get(bond);

    expect(plan?.kind).toBe('between-rows');
    expect(plan?.topHorizontalLane?.corridorKey).toBe('gap-h:0');
    expect(plan?.verticalLane).toBeUndefined();
    expect(plan?.bottomHorizontalLane).toBeUndefined();
    expect(rowGapMaxLanes.get(0)).toBe(1);
  });

  it('routes a multi-row diagonal through the gap adjacent to the end cell', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    const bond = makeSideBond(a, b);
    const { matrix, monomerToCell } = buildMatrix([
      { monomer: a, x: 0, y: 0 },
      { monomer: b, x: 3, y: 2 },
    ]);

    const { polymerBondToRoutePlan } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );
    const plan = polymerBondToRoutePlan.get(bond);

    expect(plan?.kind).toBe('between-rows');
    // dir = +1, verticalCorridorColumn = endCell.x - dir = 2
    expect(plan?.verticalCorridorColumn).toBe(2);
    expect(plan?.verticalLaneDirection).toBe(1);
    expect(plan?.verticalLane?.corridorKey).toBe('gap-v:2');
    expect(plan?.topHorizontalLane?.corridorKey).toBe('gap-h:0');
    expect(plan?.bottomHorizontalLane?.corridorKey).toBe('gap-h:1');
  });

  it('detours a blocked same-column bond at x = 0 to gap-v:-1', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    const blocker = makeMonomer();
    const bond = makeSideBond(a, b);
    const { matrix, monomerToCell } = buildMatrix([
      { monomer: a, x: 0, y: 0 },
      { monomer: blocker, x: 0, y: 1 },
      { monomer: b, x: 0, y: 2 },
    ]);

    const { polymerBondToRoutePlan } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );
    const plan = polymerBondToRoutePlan.get(bond);

    expect(plan?.kind).toBe('between-rows');
    expect(plan?.verticalCorridorColumn).toBe(0);
    expect(plan?.verticalLaneDirection).toBe(-1);
    expect(plan?.verticalLane?.corridorKey).toBe('gap-v:-1');
  });

  it('shares one vertical corridor between blocked and diagonal bonds in the same physical gap', () => {
    const blockedA = makeMonomer();
    const blockedB = makeMonomer();
    const blocker = makeMonomer();
    const diagonalA = makeMonomer();
    const diagonalB = makeMonomer();
    const blockedBond = makeSideBond(blockedA, blockedB);
    const diagonalBond = makeSideBond(diagonalA, diagonalB);
    const { matrix, monomerToCell } = buildMatrix([
      { monomer: blockedA, x: 1, y: 0 },
      { monomer: blocker, x: 1, y: 1 },
      { monomer: blockedB, x: 1, y: 2 },
      { monomer: diagonalA, x: 3, y: 0 },
      { monomer: diagonalB, x: 0, y: 2 },
    ]);

    const { polymerBondToRoutePlan } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );
    const blockedPlan = polymerBondToRoutePlan.get(blockedBond);
    const diagonalPlan = polymerBondToRoutePlan.get(diagonalBond);

    expect(blockedPlan?.verticalLane?.corridorKey).toBe('gap-v:0');
    expect(diagonalPlan?.verticalLane?.corridorKey).toBe('gap-v:0');
    expect(blockedPlan?.verticalLane?.laneIndex).not.toBe(
      diagonalPlan?.verticalLane?.laneIndex,
    );
    expect(blockedPlan?.verticalLane?.totalLanes).toBe(2);
    expect(diagonalPlan?.verticalLane?.totalLanes).toBe(2);
  });

  it('routes a multi-row diagonal leftwards through the gap adjacent to the end cell', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    const bond = makeSideBond(a, b);
    const { matrix, monomerToCell } = buildMatrix([
      { monomer: a, x: 3, y: 0 },
      { monomer: b, x: 0, y: 2 },
    ]);

    const { polymerBondToRoutePlan } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );
    const plan = polymerBondToRoutePlan.get(bond);

    expect(plan?.kind).toBe('between-rows');
    // dir = -1, verticalCorridorColumn = endCell.x - dir = 1
    expect(plan?.verticalCorridorColumn).toBe(1);
    expect(plan?.verticalLaneDirection).toBe(-1);
    expect(plan?.verticalLane?.corridorKey).toBe('gap-v:0');
  });

  it('keeps canonical endpoints by cell position for a LinkerSequenceNode bond', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    // Bond's firstMonomer is `a`, but `a` sits in the lower cell and both
    // monomers share one node (the LinkerSequenceNode swap scenario).
    const bond = makeSideBond(a, b);
    const sharedNode = { monomers: [a, b] } as unknown as SubChainNode;
    const { matrix, monomerToCell } = buildMatrix(
      [
        { monomer: b, x: 0, y: 0 },
        { monomer: a, x: 2, y: 1 },
      ],
      sharedNode,
    );

    const { polymerBondToRoutePlan } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );
    const plan = polymerBondToRoutePlan.get(bond);

    expect(plan?.startMonomer).toBe(b);
    expect(plan?.endMonomer).toBe(a);
    expect(plan?.startCell).toEqual(new Vec2(0, 0));
    expect(plan?.endCell).toEqual(new Vec2(2, 1));
  });

  it('skips non-side-chain bonds', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    const backboneBond = new PolymerBond(a, b);
    a.setBond(AttachmentPointName.R2, backboneBond);
    b.setBond(AttachmentPointName.R1, backboneBond);
    const { matrix, monomerToCell } = buildMatrix([
      { monomer: a, x: 0, y: 0 },
      { monomer: b, x: 1, y: 0 },
    ]);

    const { polymerBondToRoutePlan } = planSideChainRoutes(
      matrix,
      monomerToCell,
    );

    expect(polymerBondToRoutePlan.has(backboneBond)).toBe(false);
  });
});

describe('CanvasMatrix route plans', () => {
  it('populates polymerBondToRoutePlan and getMaxLanesForRowGap', () => {
    const a = makeMonomer();
    const b = makeMonomer();
    const c = makeMonomer();
    const d = makeMonomer();
    const bond1 = makeSideBond(a, b);
    const bond2 = makeSideBond(c, d);

    const initialMatrix = new Matrix<Cell>();
    initialMatrix.set(0, 0, new Cell(null, [], 0, 0, a));
    initialMatrix.set(1, 2, new Cell(null, [], 2, 1, b));
    initialMatrix.set(0, 1, new Cell(null, [], 1, 0, c));
    initialMatrix.set(1, 3, new Cell(null, [], 3, 1, d));

    const canvasMatrix = new CanvasMatrix(new ChainsCollection(), {
      initialMatrix,
    });

    expect(canvasMatrix.polymerBondToRoutePlan.get(bond1)?.kind).toBe(
      'between-rows',
    );
    expect(canvasMatrix.polymerBondToRoutePlan.get(bond2)?.kind).toBe(
      'between-rows',
    );
    // Both bonds share gap-h:0 with overlapping spans [0,2] and [1,3].
    expect(canvasMatrix.getMaxLanesForRowGap(0)).toBe(2);
    expect(canvasMatrix.getMaxLanesForRowGap(5)).toBe(0);
    expect(canvasMatrix.monomerToChain).toBeInstanceOf(Map);
  });

  it('resolves getColumnMonomer / getRowMonomer with exclude preference and fallback', () => {
    const m1 = makeMonomer();
    const m2 = makeMonomer();
    const m3 = makeMonomer();

    const initialMatrix = new Matrix<Cell>();
    initialMatrix.set(0, 1, new Cell(null, [], 1, 0, m1));
    initialMatrix.set(2, 1, new Cell(null, [], 1, 2, m2));
    initialMatrix.set(0, 2, new Cell(null, [], 2, 0, m3));

    const canvasMatrix = new CanvasMatrix(new ChainsCollection(), {
      initialMatrix,
    });

    expect(canvasMatrix.getColumnMonomer(1)).toBe(m1);
    expect(canvasMatrix.getColumnMonomer(1, [m1])).toBe(m2);
    // All occupants excluded: fall back to the first occupied cell.
    expect(canvasMatrix.getColumnMonomer(1, [m1, m2])).toBe(m1);
    expect(canvasMatrix.getColumnMonomer(9)).toBeUndefined();

    expect(canvasMatrix.getRowMonomer(0)).toBe(m1);
    expect(canvasMatrix.getRowMonomer(0, [m1])).toBe(m3);
    expect(canvasMatrix.getRowMonomer(0, [m1, m2, m3])).toBe(m1);
    expect(canvasMatrix.getRowMonomer(9)).toBeUndefined();
  });
});
