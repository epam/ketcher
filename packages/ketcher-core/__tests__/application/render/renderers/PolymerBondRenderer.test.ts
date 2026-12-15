import { vi } from 'vitest';
import { CoreEditor } from 'application/editor';
import { resetEditorInstance } from 'application/editor/editorSingleton';
import type { FlexModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/FlexModePolymerBondRenderer';
import { SnakeModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/SnakeModePolymerBondRenderer';
import { PeptideRenderer } from 'application/render/renderers/PeptideRenderer';
import { SideChainConnectionBondRendererUtility } from 'application/render/renderers/PolymerBondRenderer/SideChainConnectionBondRendererUtility';
import { Peptide, Vec2 } from 'domain/entities';
import { PolymerBond } from 'domain/entities/PolymerBond';
import { Cell } from 'domain/entities/canvas-matrix/Cell';
import { Connection } from 'domain/entities/canvas-matrix/Connection';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';
import { getFinishedPolymerBond, peptideMonomerItem } from '../../../mock-data';

type FlexModeOrSnakeModePolymerBondRenderer =
  FlexModePolymerBondRenderer | SnakeModePolymerBondRenderer;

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

  // Regression: an unfinished bond (dragged from an attachment point) is drawn
  // as a straight line, so moving its end must take the graph-bond path and
  // find the line hover area instead of asserting on a missing one.
  it('moves the end of an unfinished bond in snake mode without throwing', () => {
    const canvas = createPolymerEditorCanvas();
    const editor = new CoreEditor({
      theme: {},
      canvas,
      renderersContainer: createRenderersManager(),
    });
    expect(editor).toBeDefined();

    const peptide = new Peptide(peptideMonomerItem);
    peptide.moveAbsolute(new Vec2(10, 10));
    // @ts-expect-error TS6133: Instantiated for side effects (renderer self-registers with monomer)
    const _peptideRenderer = new PeptideRenderer(peptide);
    const polymerBond = new PolymerBond(peptide);
    polymerBond.moveBondEndAbsolute(90, 100);
    const renderer = new SnakeModePolymerBondRenderer(polymerBond);
    global.SVGElement.prototype.getBBox = vi.fn();
    vi.spyOn(global.SVGElement.prototype, 'getBBox').mockImplementation(
      () => ({ width: 30, height: 20 }) as DOMRect,
    );

    renderer.show();

    expect(() => renderer.moveEnd()).not.toThrow();

    resetEditorInstance();
  });
});
