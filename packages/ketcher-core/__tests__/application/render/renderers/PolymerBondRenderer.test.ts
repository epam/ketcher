import { vi } from 'vitest';
import type { FlexModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/FlexModePolymerBondRenderer';
import { SnakeModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/SnakeModePolymerBondRenderer';
import { SnakeMode } from 'application/editor/modes/SnakeMode';
import { CoreEditor } from 'application/editor/Editor';
import { EditorHistory } from 'application/editor/EditorHistory';
import { MonomerSequenceNode } from 'domain/entities/MonomerSequenceNode';
import { Chain } from 'domain/entities/monomer-chains/Chain';
import { PeptideSubChain } from 'domain/entities/monomer-chains/PeptideSubChain';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import { CanvasMatrix } from 'domain/entities/canvas-matrix/CanvasMatrix';
import { Vec2 } from 'domain/entities/vec2';
import { resetEditorInstance } from 'application/editor/editorSingleton';
import { Cell } from 'domain/entities/canvas-matrix/Cell';
import { Connection } from 'domain/entities/canvas-matrix/Connection';
import { HydrogenBond } from 'domain/entities/HydrogenBond';
import { PolymerBondRendererFactory } from 'application/render/renderers/PolymerBondRenderer/PolymerBondRendererFactory';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { SubChainNode } from 'domain/entities/monomer-chains/types';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';
import { SideChainConnectionBondRendererUtility } from 'application/render/renderers/PolymerBondRenderer/SideChainConnectionBondRendererUtility';
import {
  coreEditorTheme,
  getFinishedPolymerBond,
  polymerEditorTheme,
} from '../../../mock-data';

type FlexModeOrSnakeModePolymerBondRenderer =
  | FlexModePolymerBondRenderer
  | SnakeModePolymerBondRenderer;

const createChain = (
  node: SubChainNode,
  length: number,
  atChainStart: boolean,
) => {
  const chain = new Chain();
  const subChain = new PeptideSubChain();
  const nodes = [node];
  if (length > 1) {
    const neighbor = new MonomerSequenceNode(
      getFinishedPolymerBond(0, 0, 1, 0).firstMonomer,
    );
    if (atChainStart) {
      nodes.push(neighbor);
    } else {
      nodes.unshift(neighbor);
    }
  }
  nodes.forEach((chainNode) => subChain.add(chainNode));
  chain.subChains.push(subChain);
  return chain;
};

const showSnakeRoutes = (editor: CoreEditor, bonds: PolymerBond[]) => {
  for (const bond of bonds) {
    for (const monomer of [bond.firstMonomer, bond.secondMonomer]) {
      if (monomer) editor.renderersContainer.addMonomer(monomer);
    }
  }
  for (const bond of bonds) {
    const renderer = bond.renderer;
    if (!(renderer instanceof SnakeModePolymerBondRenderer)) {
      throw new TypeError('Expected a Snake bond renderer');
    }
    editor.renderersContainer.polymerBonds.set(bond.id, renderer);
    renderer.show();
  }
};

const addOverlappingRoute = (
  y1: number,
  y2: number,
  hydrogenNeighbor: boolean,
  atChainStart: boolean,
  neighborRows: [number, number],
  monomerToChain: Map<BaseMonomer, Chain>,
  polymerBondToCells: Map<PolymerBond, Cell[]>,
) => {
  const neighborCovalent = getFinishedPolymerBond(15, y1, 15, y2);
  const neighborBond = hydrogenNeighbor
    ? new HydrogenBond(
        neighborCovalent.firstMonomer,
        neighborCovalent.secondMonomer,
      )
    : neighborCovalent;
  if (hydrogenNeighbor) {
    PolymerBondRendererFactory.createInstance(neighborBond);
    neighborBond.firstMonomer.hydrogenBonds.push(neighborBond);
    neighborBond.secondMonomer?.hydrogenBonds.push(neighborBond);
  }
  const { firstMonomer, secondMonomer } = neighborBond;
  if (!secondMonomer) {
    throw new Error('Expected a finished overlapping bond');
  }
  if (!hydrogenNeighbor) {
    firstMonomer.attachmentPointsToBonds.R2 = neighborBond;
    secondMonomer.attachmentPointsToBonds.R2 = neighborBond;
  }
  const nodes = [firstMonomer, secondMonomer].map((monomer) => {
    const node = new MonomerSequenceNode(monomer);
    monomerToChain.set(monomer, createChain(node, 2, atChainStart));
    return node;
  });
  const connection = new Connection(null, 90, true, neighborBond, 0, 0);
  polymerBondToCells.set(neighborBond, [
    new Cell(nodes[0], [connection], 2, neighborRows[0], firstMonomer),
    new Cell(nodes[1], [connection], 2, neighborRows[1], secondMonomer),
  ]);
};

const selectRouteMonomers = (
  editor: CoreEditor,
  polymerBondToCells: Map<PolymerBond, Cell[]>,
  polymerBond: PolymerBond,
  moveOverlappingOnly: boolean,
) => {
  const manager = editor.drawingEntitiesManager;
  for (const bond of polymerBondToCells.keys()) {
    manager.polymerBonds.set(bond.id, bond);
    for (const monomer of [bond.firstMonomer, bond.secondMonomer]) {
      if (monomer) {
        manager.monomers.set(monomer.id, monomer);
        monomer.selected = !moveOverlappingOnly || bond !== polymerBond;
      }
    }
  }
};

const exerciseRouteUpdates = (
  editor: CoreEditor,
  polymerBondToCells: Map<PolymerBond, Cell[]>,
  polymerBond: PolymerBond,
  polymerBondRenderer: SnakeModePolymerBondRenderer,
  {
    moveX,
    refreshOnly,
    deleteNeighbor,
    moveOverlappingOnly,
  }: {
    moveX: number;
    refreshOnly: boolean;
    deleteNeighbor: boolean;
    moveOverlappingOnly: boolean;
  },
) => {
  const bodyElement = polymerBondRenderer.bodyElement?.node();
  const preservedBodyElements: boolean[] = [];
  const movementPaths: Array<string | undefined> = [];
  const deletionPaths: Array<string | undefined> = [];
  let lanePlansDuringRefresh = 0;
  if (refreshOnly) {
    const planLanes = vi.spyOn(
      SideChainConnectionBondRendererUtility,
      'assignOuterConnectionLanes',
    );
    editor.renderersContainer.update();
    lanePlansDuringRefresh = planLanes.mock.calls.length;
    planLanes.mockRestore();
    preservedBodyElements.push(
      bodyElement === polymerBondRenderer.bodyElement?.node(),
    );
  }
  if (moveX || deleteNeighbor) {
    selectRouteMonomers(
      editor,
      polymerBondToCells,
      polymerBond,
      moveOverlappingOnly,
    );
  }
  if (moveX) {
    const manager = editor.drawingEntitiesManager;
    const move = manager.moveSelectedDrawingEntities(new Vec2(moveX, 0));
    editor.renderersContainer.update(move);
    movementPaths.push(polymerBondRenderer.bodyElement?.attr('d'));
    preservedBodyElements.push(
      bodyElement === polymerBondRenderer.bodyElement?.node(),
    );
    move.invert(editor.renderersContainer);
    movementPaths.push(polymerBondRenderer.bodyElement?.attr('d'));
    preservedBodyElements.push(
      bodyElement === polymerBondRenderer.bodyElement?.node(),
    );
    move.execute(editor.renderersContainer);
    movementPaths.push(polymerBondRenderer.bodyElement?.attr('d'));
    preservedBodyElements.push(
      bodyElement === polymerBondRenderer.bodyElement?.node(),
    );
  }
  if (deleteNeighbor) {
    const neighbor = [...polymerBondToCells.keys()].find(
      (bond) => bond !== polymerBond,
    );
    if (!neighbor) throw new Error('Expected a neighboring route');
    const deletion = editor.drawingEntitiesManager.deletePolymerBond(neighbor);
    editor.renderersContainer.update(deletion);
    deletionPaths.push(polymerBondRenderer.bodyElement?.attr('d'));
    deletion.invert(editor.renderersContainer);
    deletionPaths.push(polymerBondRenderer.bodyElement?.attr('d'));
    deletion.execute(editor.renderersContainer);
    deletionPaths.push(polymerBondRenderer.bodyElement?.attr('d'));
  }
  return {
    movementPaths,
    preservedBodyElements,
    lanePlansDuringRefresh,
    deletionPaths,
  };
};

const renderSnakeSideConnectionPath = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  firstAttachmentPoint: 'R1' | 'R2' | 'R3',
  secondAttachmentPoint: 'R1' | 'R2' | 'R3',
  {
    chainsHaveBackbones = true,
    atChainStart = false,
    isVertical = true,
    hydrogen = false,
    overlappingRoute = false,
    moveX = 0,
    moveOverlappingOnly = false,
    neighborRows = [0, 2],
    refreshOnly = false,
    deleteNeighbor = false,
    hydrogenNeighbor = false,
  }: {
    chainsHaveBackbones?: boolean;
    atChainStart?: boolean;
    isVertical?: boolean;
    hydrogen?: boolean;
    overlappingRoute?: boolean;
    moveX?: number;
    moveOverlappingOnly?: boolean;
    neighborRows?: [number, number];
    refreshOnly?: boolean;
    deleteNeighbor?: boolean;
    hydrogenNeighbor?: boolean;
  } = {},
) => {
  const canvas = createPolymerEditorCanvas();
  const editor = new CoreEditor({
    canvas,
    theme: coreEditorTheme,
    mode: new SnakeMode(),
    renderersContainer: createRenderersManager(polymerEditorTheme),
  });

  const covalentBond = getFinishedPolymerBond(x1, y1, x2, y2);
  const polymerBond = hydrogen
    ? new HydrogenBond(covalentBond.firstMonomer, covalentBond.secondMonomer)
    : covalentBond;
  if (hydrogen) {
    PolymerBondRendererFactory.createInstance(polymerBond);
    polymerBond.firstMonomer.hydrogenBonds.push(polymerBond);
    polymerBond.secondMonomer?.hydrogenBonds.push(polymerBond);
  }
  const secondMonomer = polymerBond.secondMonomer;

  if (!secondMonomer) {
    throw new Error('Expected a finished polymer bond');
  }

  if (!hydrogen) {
    polymerBond.firstMonomer.attachmentPointsToBonds[firstAttachmentPoint] =
      polymerBond;
    secondMonomer.attachmentPointsToBonds[secondAttachmentPoint] = polymerBond;
  }
  polymerBond.moveToLinkedEntities();

  const firstNode = new MonomerSequenceNode(polymerBond.firstMonomer);
  const lastNode = new MonomerSequenceNode(secondMonomer);
  const firstChain = createChain(
    firstNode,
    chainsHaveBackbones ? 2 : 1,
    atChainStart,
  );
  const secondChain = createChain(
    lastNode,
    chainsHaveBackbones ? 2 : 1,
    atChainStart,
  );
  const connection = () =>
    new Connection(null, 90, isVertical, polymerBond, 0, 0);
  const cells = [
    new Cell(firstNode, [connection()], 0, 0, polymerBond.firstMonomer),
    new Cell(null, [connection()], 1, 1),
    new Cell(lastNode, [connection()], 1, 2, secondMonomer),
  ];

  const polymerBondToCells = new Map([[polymerBond, cells]]);
  const monomerToChain = new Map([
    [polymerBond.firstMonomer, firstChain],
    [secondMonomer, secondChain],
  ]);

  if (overlappingRoute) {
    addOverlappingRoute(
      y1,
      y2,
      hydrogenNeighbor,
      atChainStart,
      neighborRows,
      monomerToChain,
      polymerBondToCells,
    );
  }

  const matrix = new CanvasMatrix(new ChainsCollection());
  matrix.polymerBondToCells = polymerBondToCells;
  matrix.polymerBondToConnections = new Map(
    [...polymerBondToCells].map(([bond, route]) => [
      bond,
      route.flatMap((cell) => cell.connections),
    ]),
  );
  monomerToChain.forEach((chain, monomer) => {
    matrix.monomerToChain.set(monomer, chain);
  });
  editor.drawingEntitiesManager.canvasMatrix = matrix;
  editor.drawingEntitiesManager.monomers.set(
    polymerBond.firstMonomer.id,
    polymerBond.firstMonomer,
  );
  editor.drawingEntitiesManager.monomers.set(secondMonomer.id, secondMonomer);

  globalThis.SVGElement.prototype.getBBox = vi.fn();
  vi.spyOn(globalThis.SVGElement.prototype, 'getBBox').mockImplementation(
    () => ({ width: 30, height: 20 }) as DOMRect,
  );

  const polymerBondRenderer =
    polymerBond.renderer as SnakeModePolymerBondRenderer;
  if (moveX || refreshOnly || deleteNeighbor) {
    showSnakeRoutes(editor, [...polymerBondToCells.keys()]);
  } else {
    polymerBondRenderer.show();
  }
  const path = polymerBondRenderer.bodyElement?.attr('d');
  const updates = exerciseRouteUpdates(
    editor,
    polymerBondToCells,
    polymerBond,
    polymerBondRenderer,
    { moveX, refreshOnly, deleteNeighbor, moveOverlappingOnly },
  );
  const endpointAngles = [
    polymerBondRenderer.getSideConnectionEndpointAngle(
      polymerBond.firstMonomer,
    ),
    polymerBondRenderer.getSideConnectionEndpointAngle(secondMonomer),
  ];

  EditorHistory.getInstance(editor).destroy();
  resetEditorInstance();
  canvas.remove();

  if (!path) {
    throw new Error('Expected the polymer bond path to be rendered');
  }

  return { path, endpointAngles, ...updates };
};

// TODO: Split to two test files.
describe('Polymer Bond Renderer', () => {
  it('should render bond', () => {
    const canvas = createPolymerEditorCanvas();
    const polymerBond = getFinishedPolymerBond(10, 10, 90, 100);
    polymerBond.moveToLinkedEntities();
    const polymerBondRenderer =
      polymerBond.renderer as FlexModeOrSnakeModePolymerBondRenderer;
    globalThis.SVGElement.prototype.getBBox = vi.fn();
    vi.spyOn(globalThis.SVGElement.prototype, 'getBBox').mockImplementation(
      () => ({ width: 30, height: 20 }) as DOMRect,
    );
    polymerBondRenderer.show();

    expect(canvas).toMatchSnapshot();
  });

  it('routes R2-R2 bonds to the right with rounded corners and backbone clearance', () => {
    const { path } = renderSnakeSideConnectionPath(10, 10, 10, 100, 'R2', 'R2');

    expect(path).toBe(
      'M 400,400 L 402,400 q 5,0 5,5 L 407,3995 q 0,5 -5,5 L 400,4000',
    );
  });

  it.each([
    [-1, false],
    [1, false],
    [-1, true],
    [1, true],
  ] as const)(
    'translates outer routes by %s model units with overlapping route %s and undo/redo',
    (moveX, overlappingRoute) => {
      const { path, movementPaths } = renderSnakeSideConnectionPath(
        10,
        10,
        10,
        100,
        'R2',
        'R2',
        { moveX, overlappingRoute },
      );
      const translated = path.replaceAll(
        /([ML]) (-?\d+),/g,
        (_, command: string, x: string) =>
          `${command} ${Number(x) + moveX * 40},`,
      );
      expect(movementPaths).toEqual([translated, path, translated]);
    },
  );

  it('redraws an unselected route when its shared baseline moves, including undo/redo', () => {
    const { path, movementPaths } = renderSnakeSideConnectionPath(
      10,
      10,
      10,
      100,
      'R2',
      'R2',
      { moveX: -0.2, overlappingRoute: true, moveOverlappingOnly: true },
    );
    const updatedBaseline = path.replaceAll(
      /L (-?\d+),/g,
      (_, x: string) => `L ${Number(x) === 400 ? x : Number(x) - 8},`,
    );
    expect(movementPaths).toEqual([updatedBaseline, path, updatedBaseline]);
  });

  it('preserves outer route SVG elements on a view-model refresh without geometry changes', () => {
    const { preservedBodyElements, lanePlansDuringRefresh } =
      renderSnakeSideConnectionPath(10, 10, 10, 100, 'R2', 'R2', {
        refreshOnly: true,
      });
    expect(preservedBodyElements).toEqual([true]);
    expect(lanePlansDuringRefresh).toBe(0);
  });

  it('preserves a disjoint outer route during movement and undo/redo of another group', () => {
    const { path, movementPaths, preservedBodyElements } =
      renderSnakeSideConnectionPath(10, 10, 10, 100, 'R2', 'R2', {
        moveX: -0.2,
        overlappingRoute: true,
        moveOverlappingOnly: true,
        neighborRows: [4, 6],
      });
    expect(movementPaths).toEqual([path, path, path]);
    expect(preservedBodyElements).toEqual([true, true, true]);
  });

  it('updates a left route when a monomer outside its overlap group moves the canvas edge', () => {
    const { path, movementPaths } = renderSnakeSideConnectionPath(
      10,
      10,
      10,
      100,
      'R1',
      'R1',
      {
        atChainStart: true,
        moveX: -10,
        overlappingRoute: true,
        moveOverlappingOnly: true,
        neighborRows: [4, 6],
      },
    );
    expect(movementPaths[0]).not.toBe(path);
    expect(movementPaths[1]).toBe(path);
    expect(movementPaths[2]).toBe(movementPaths[0]);
  });

  it.each([false, true])(
    'updates shared lanes after deleting a route (hydrogen %s) and undo/redo',
    (hydrogenNeighbor) => {
      const { path, deletionPaths } = renderSnakeSideConnectionPath(
        10,
        10,
        10,
        100,
        'R2',
        'R2',
        { overlappingRoute: true, deleteNeighbor: true, hydrogenNeighbor },
      );
      const singleRoute =
        'M 400,400 L 402,400 q 5,0 5,5 L 407,3995 q 0,5 -5,5 L 400,4000';
      expect(deletionPaths).toEqual([singleRoute, path, singleRoute]);
    },
  );

  it.each(['R1', 'R3'] as const)(
    'routes %s connections at chain starts to the left with matching bends and clearance',
    (attachmentPoint) => {
      const { path } = renderSnakeSideConnectionPath(
        10,
        10,
        10,
        100,
        attachmentPoint,
        attachmentPoint,
        { atChainStart: true },
      );

      expect(path).toBe(
        'M 400,400 L 398,400 q -5,0 -5,5 L 393,3995 q 0,5 5,5 L 400,4000',
      );
    },
  );

  it('rounds both bends when a side connection runs upwards', () => {
    const { path } = renderSnakeSideConnectionPath(10, 100, 10, 10, 'R2', 'R2');

    expect(path).toBe(
      'M 400,4000 L 402,4000 q 5,0 5,-5 L 407,405 q 0,-5 -5,-5 L 400,400',
    );
  });

  it.each([
    ['R3-R2 chain ends', 'R3', 'R2', {}],
    ['R2-R2 standalone monomers', 'R2', 'R2', { chainsHaveBackbones: false }],
    ['hydrogen-bonded chain ends', 'R2', 'R2', { hydrogen: true }],
  ] as const)(
    'routes %s to the right in Snake mode',
    (_, first, second, options) => {
      const { path } = renderSnakeSideConnectionPath(
        10,
        10,
        10,
        100,
        first,
        second,
        options,
      );

      expect(path).toBe(
        'M 400,400 L 402,400 q 5,0 5,5 L 407,3995 q 0,5 -5,5 L 400,4000',
      );
    },
  );

  it('keeps R3-R3 connections away from chain starts on the existing route', () => {
    const { path } = renderSnakeSideConnectionPath(10, 10, 10, 100, 'R3', 'R3');

    expect(path).toMatch(/^M ([^,]+),[^ ]+ L \1,[^ ]+ H /);
  });

  it('routes R2-R2 bonds out the right side of terminals in different columns', () => {
    const { path, endpointAngles } = renderSnakeSideConnectionPath(
      10,
      10,
      15,
      100,
      'R2',
      'R2',
      { isVertical: false },
    );

    expect(path).toBe(
      'M 400,400 L 602,400 q 5,0 5,5 L 607,3995 q 0,5 -5,5 L 600,4000',
    );
    expect(endpointAngles).toEqual([Math.PI, Math.PI]);
  });

  it('places a shorter right-side route against the wider overlapping route baseline', () => {
    const { path } = renderSnakeSideConnectionPath(
      10,
      10,
      10,
      100,
      'R2',
      'R2',
      {
        overlappingRoute: true,
      },
    );

    expect(path).toContain('L 607,3995');
  });

  it('aligns occupied attachment indicators with the outer side of both endpoints', () => {
    const { endpointAngles: leftAngles } = renderSnakeSideConnectionPath(
      10,
      10,
      10,
      100,
      'R3',
      'R3',
      { atChainStart: true },
    );
    const { endpointAngles: rightAngles } = renderSnakeSideConnectionPath(
      10,
      10,
      10,
      100,
      'R2',
      'R2',
    );

    expect(leftAngles).toEqual([0, 0]);
    expect(rightAngles).toEqual([Math.PI, Math.PI]);
  });

  it('keeps hydrogen bonds between chain starts on the existing route', () => {
    const { path } = renderSnakeSideConnectionPath(
      10,
      10,
      10,
      100,
      'R3',
      'R3',
      { atChainStart: true, hydrogen: true },
    );

    expect(path).toMatch(/^M ([^,]+),[^ ]+ L \1,[^ ]+ H /);
  });

  it('keeps a vertical side-chain bond in its lane when the bend reverses', () => {
    createPolymerEditorCanvas();
    const bond = getFinishedPolymerBond(10, 10, 10, 100);
    const connection = new Connection(null, 90, true, bond, 0, 0);
    const cell = new Cell(null, [connection], 0, 0);
    const route = {
      cell,
      connection,
      horizontal: true,
      turnPoint: 100,
      turnPointIsUsed: true,
    };

    const bendFromRight =
      SideChainConnectionBondRendererUtility.calculatePathPartAndTurnPoint({
        ...route,
        direction: 180,
      });
    const bendFromLeft =
      SideChainConnectionBondRendererUtility.calculatePathPartAndTurnPoint({
        ...route,
        direction: 0,
      });

    expect(bendFromRight.pathPart).toMatch(/^H 105 q .* -5,5 /);
    expect(bendFromLeft.pathPart).toMatch(/^H 95 q .* 5,5 /);
  });
});
