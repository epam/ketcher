import { CoreEditor } from 'application/editor';
import { resetEditorInstance } from 'application/editor/editorSingleton';
import { SnakeModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/SnakeModePolymerBondRenderer';
import { CanvasMatrix } from 'domain/entities/canvas-matrix/CanvasMatrix';
import { Cell } from 'domain/entities/canvas-matrix/Cell';
import { Connection } from 'domain/entities/canvas-matrix/Connection';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import { MonomerSequenceNode } from 'domain/entities/MonomerSequenceNode';
import { AttachmentPointName } from 'domain/types';
import { select } from 'd3';
import { vi } from 'vitest';
import type { FlexModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/FlexModePolymerBondRenderer';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';
import { SideChainConnectionBondRendererUtility } from 'application/render/renderers/PolymerBondRenderer/SideChainConnectionBondRendererUtility';
import { getFinishedPolymerBond } from '../../../mock-data';

type FlexModeOrSnakeModePolymerBondRenderer =
  | FlexModePolymerBondRenderer
  | SnakeModePolymerBondRenderer;

// TODO: Split to two test files.
describe('Polymer Bond Renderer', () => {
  afterEach(() => resetEditorInstance());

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

  it('follows local cell rows when routing side-connection corners', () => {
    const canvas = createPolymerEditorCanvas();
    const editor = new CoreEditor({
      canvas,
      theme: {},
      renderersContainer: createRenderersManager(),
    });
    const canvasMatrix = new CanvasMatrix(ChainsCollection.fromMonomers([]));
    editor.drawingEntitiesManager.canvasMatrix = canvasMatrix;

    const polymerBond = getFinishedPolymerBond(22.25, 1.25, 35.65, 2.525);
    const firstMonomer = polymerBond.firstMonomer;
    const secondMonomer = polymerBond.secondMonomer;
    if (!secondMonomer) {
      throw new Error('Expected a finished polymer bond');
    }
    firstMonomer.setBond(AttachmentPointName.R3, polymerBond);
    secondMonomer.setBond(AttachmentPointName.R4, polymerBond);
    polymerBond.moveToLinkedEntities();

    const firstNode = new MonomerSequenceNode(firstMonomer);
    const lastNode = new MonomerSequenceNode(secondMonomer);
    const cells = [
      new Cell(
        firstNode,
        [new Connection(lastNode, 0, false, polymerBond, 1, 1)],
        0,
        0,
        firstMonomer,
      ),
      new Cell(
        lastNode,
        [new Connection(lastNode, 90, false, polymerBond, 0, 1)],
        1,
        1,
        secondMonomer,
      ),
      new Cell(
        lastNode,
        [
          new Connection(
            firstNode,
            { x: 0, y: 90 },
            false,
            polymerBond,
            1 / 3,
            1,
          ),
        ],
        2,
        2,
        secondMonomer,
      ),
    ];
    canvasMatrix.polymerBondToCells.set(polymerBond, cells);

    const renderer = new SnakeModePolymerBondRenderer(polymerBond);
    const path = renderer.appendBond(select(canvas).append('g'));
    const pathD = path?.attr('d');

    expect(pathD).toContain('q 5,0 5,-5');
    expect(pathD).toContain('q 0,-5 5,-5');
    expect(pathD).toContain('V 63 q 0,-5 5,-5');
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
      bendYDirection: 1 as const,
      currentY: 0,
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
