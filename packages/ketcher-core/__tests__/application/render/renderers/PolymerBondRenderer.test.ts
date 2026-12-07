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
  FlexModePolymerBondRenderer | SnakeModePolymerBondRenderer;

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
  }: {
    chainsHaveBackbones?: boolean;
    atChainStart?: boolean;
    isVertical?: boolean;
    hydrogen?: boolean;
    overlappingRoute?: boolean;
    moveX?: number;
    moveOverlappingOnly?: boolean;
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
  const createChain = (node: SubChainNode, length: number) => {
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
  const firstChain = createChain(firstNode, chainsHaveBackbones ? 2 : 1);
  const secondChain = createChain(lastNode, chainsHaveBackbones ? 2 : 1);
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
    const neighborBond = getFinishedPolymerBond(15, y1, 15, y2);
    const { firstMonomer, secondMonomer } = neighborBond;
    if (!secondMonomer) {
      throw new Error('Expected a finished overlapping bond');
    }
    firstMonomer.attachmentPointsToBonds.R2 = neighborBond;
    secondMonomer.attachmentPointsToBonds.R2 = neighborBond;
    const nodes = [firstMonomer, secondMonomer].map((monomer) => {
      const node = new MonomerSequenceNode(monomer);
      monomerToChain.set(monomer, createChain(node, 2));
      return node;
    });
    const connection = new Connection(null, 90, true, neighborBond, 0, 0);
    polymerBondToCells.set(neighborBond, [
      new Cell(nodes[0], [connection], 2, 0, firstMonomer),
      new Cell(nodes[1], [connection], 2, 2, secondMonomer),
    ]);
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
  if (moveX) {
    for (const bond of polymerBondToCells.keys()) {
      for (const monomer of [bond.firstMonomer, bond.secondMonomer]) {
        if (monomer) editor.renderersContainer.addMonomer(monomer);
      }
    }
    for (const bond of polymerBondToCells.keys()) {
      const renderer = bond.renderer;
      if (!(renderer instanceof SnakeModePolymerBondRenderer)) {
        throw new Error('Expected a Snake bond renderer');
      }
      editor.renderersContainer.polymerBonds.set(bond.id, renderer);
      renderer.show();
    }
  } else {
    polymerBondRenderer.show();
  }
  const path = polymerBondRenderer.bodyElement?.attr('d');
  const movementPaths: Array<string | undefined> = [];
  if (moveX) {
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
    const move = manager.moveSelectedDrawingEntities(new Vec2(moveX, 0));
    editor.renderersContainer.update(move);
    movementPaths.push(polymerBondRenderer.bodyElement?.attr('d'));
    move.invert(editor.renderersContainer);
    movementPaths.push(polymerBondRenderer.bodyElement?.attr('d'));
    move.execute(editor.renderersContainer);
    movementPaths.push(polymerBondRenderer.bodyElement?.attr('d'));
  }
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

  return { path, endpointAngles, movementPaths };
};

// TODO: Split to two test files.
describe('Polymer Bond Renderer', () => {
  it('should render bond', () => {
    const canvas = createPolymerEditorCanvas();
    const polymerBond = getFinishedPolymerBond(10, 10, 90, 100);
    polymerBond.moveToLinkedEntities();
    const polymerBondRenderer =
      polymerBond.renderer as FlexModeOrSnakeModePolymerBondRenderer;
    global.SVGElement.prototype.getBBox = vi.fn();
    vi.spyOn(global.SVGElement.prototype, 'getBBox').mockImplementation(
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
      const translated = path.replace(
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
    const updatedBaseline = path.replace(
      /L (-?\d+),/g,
      (_, x: string) => `L ${Number(x) === 400 ? x : Number(x) - 8},`,
    );
    expect(movementPaths).toEqual([updatedBaseline, path, updatedBaseline]);
  });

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
