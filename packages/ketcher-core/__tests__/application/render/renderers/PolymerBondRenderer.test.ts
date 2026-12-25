import { vi } from 'vitest';
import type { FlexModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/FlexModePolymerBondRenderer';
import { SnakeModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/SnakeModePolymerBondRenderer';
import {
  provideEditorInstance,
  resetEditorInstance,
  setEditorInstance,
} from 'application/editor/editorSingleton';
import type { CoreEditor } from 'application/editor/Editor';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { SideChainRoutePlan } from 'domain/entities/canvas-matrix/sideChainRoutePlanner';
import { CanvasMatrix } from 'domain/entities/canvas-matrix/CanvasMatrix';
import { Cell } from 'domain/entities/canvas-matrix/Cell';
import { Matrix } from 'domain/entities/canvas-matrix/Matrix';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { Peptide } from 'domain/entities/Peptide';
import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import type { DrawingEntity } from 'domain/entities/DrawingEntity';
import { Vec2 } from 'domain/entities/vec2';
import { AttachmentPointName } from 'domain/types';
import { createPolymerEditorCanvas } from '../../../helpers/dom';
import { getFinishedPolymerBond, peptideMonomerItem } from '../../../mock-data';

type FlexModeOrSnakeModePolymerBondRenderer =
  | FlexModePolymerBondRenderer
  | SnakeModePolymerBondRenderer;

// TODO: Split to two test files.
describe('Polymer Bond Renderer', () => {
  afterEach(() => {
    resetEditorInstance();
  });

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

  describe('side-connection bonds in Snake mode', () => {
    function setupSideConnectionBond({
      secondPosition = new Vec2(1.5, 1.5),
    }: { secondPosition?: Vec2 } = {}) {
      createPolymerEditorCanvas();
      const bond = getFinishedPolymerBond(0, 0, 1.5, 1.5);
      bond.firstMonomer.setBond(AttachmentPointName.R3, bond);
      bond.secondMonomer?.setBond(AttachmentPointName.R3, bond);
      bond.isOverlappedByMonomer = false;
      bond.moveToLinkedEntities();

      const renderer = new SnakeModePolymerBondRenderer(bond);
      const plan: SideChainRoutePlan = {
        kind: 'between-rows',
        startMonomer: bond.firstMonomer,
        endMonomer: bond.secondMonomer as SideChainRoutePlan['endMonomer'],
        startCell: new Vec2(0, 0),
        endCell: new Vec2(1, 1),
        topHorizontalLane: {
          corridorKey: 'gap-h:0',
          laneIndex: 0,
          totalLanes: 1,
        },
      };
      const routePlanMap = new Map([[bond, plan]]);

      setEditorInstance({
        mode: { modeName: 'snake-layout-mode' },
        canvas: document.body,
        drawingEntitiesManager: {
          canvasMatrix: { polymerBondToRoutePlan: routePlanMap },
        },
      } as unknown as CoreEditor);

      if (secondPosition) {
        bond.secondMonomer?.moveAbsolute(secondPosition);
        bond.moveToLinkedEntities();
      }

      return { bond, renderer, plan };
    }

    function expectNoBackwardsBends(path: string) {
      const points: Vec2[] = [];
      const matches = path.matchAll(/[MLQ]\s*(-?[\d.]+),(-?[\d.]+)/g);
      for (const match of matches) {
        points.push(new Vec2(Number(match[1]), Number(match[2])));
      }
      const distinctPoints = points.filter(
        (point, index) =>
          index === 0 ||
          point.x !== points[index - 1].x ||
          point.y !== points[index - 1].y,
      );
      for (let index = 1; index < distinctPoints.length - 1; index++) {
        const incomingVector = Vec2.diff(
          distinctPoints[index],
          distinctPoints[index - 1],
        );
        const outgoingVector = Vec2.diff(
          distinctPoints[index + 1],
          distinctPoints[index],
        );
        expect(Vec2.dot(incomingVector, outgoingVector)).toBeGreaterThanOrEqual(
          -1e-9,
        );
      }
    }

    it('renders a rounded path with the side-connection attributes', () => {
      const { bond, renderer } = setupSideConnectionBond();
      renderer.show();

      const pathElement = document.querySelector(
        `path[data-bondid="${bond.id}"]`,
      );
      expect(pathElement).not.toBeNull();
      expect(pathElement?.getAttribute('class')).toContain('polymer-bond-body');
      expect(pathElement?.getAttribute('data-testid')).toBe('bond');
      expect(pathElement?.getAttribute('data-bondtype')).toBe('covalent');
      expect(pathElement?.getAttribute('data-frommonomerid')).toBe(
        String(bond.firstMonomer.id),
      );
      expect(pathElement?.getAttribute('data-tomonomerid')).toBe(
        String(bond.secondMonomer?.id),
      );
      expect(pathElement?.getAttribute('data-fromattachmentpoint')).toBe('R3');
      expect(pathElement?.getAttribute('data-toattachmentpoint')).toBe('R3');
      expect(pathElement?.getAttribute('stroke')).toBe('#43B5C0');
      expect(pathElement?.getAttribute('fill')).toBe('none');

      const pathAttribute = pathElement?.getAttribute('d') ?? '';
      expect(pathAttribute).toMatch(/^M /);
      expect(pathAttribute).toContain('Q ');
      expect(pathAttribute).not.toContain('NaN');
      expectNoBackwardsBends(pathAttribute);
    });

    it('updates corners cleanly when the lower monomer is dragged above the upper', () => {
      const { bond, renderer } = setupSideConnectionBond();
      renderer.show();
      const before = renderer.bodyElement?.attr('d');

      bond.secondMonomer?.moveAbsolute(new Vec2(1.5, -1.5));
      bond.moveToLinkedEntities();
      expect(() => renderer.moveEnd()).not.toThrow();

      const after = renderer.bodyElement?.attr('d') ?? '';
      expect(after).not.toBe(before);
      expect(after).not.toContain('NaN');
      expect(after).toContain('Q ');
      const endCanvas = Coordinates.modelToCanvas(bond.endPosition);
      expect(after.endsWith(`L ${endCanvas.x},${endCanvas.y}`)).toBe(true);
      expectNoBackwardsBends(after);
    });

    it('updates the path on moveStart/moveEnd without throwing', () => {
      const { bond, renderer } = setupSideConnectionBond();
      renderer.show();
      const before = renderer.bodyElement?.attr('d');

      bond.firstMonomer.moveAbsolute(new Vec2(-1, 0));
      bond.moveToLinkedEntities();
      expect(() => renderer.moveStart()).not.toThrow();
      expect(() => renderer.moveEnd()).not.toThrow();

      const after = renderer.bodyElement?.attr('d') ?? '';
      expect(after).not.toBe(before);
      const startCanvas = Coordinates.modelToCanvas(bond.startPosition);
      expect(after.startsWith(`M ${startCanvas.x},${startCanvas.y}`)).toBe(
        true,
      );
      expectNoBackwardsBends(after);
    });

    it('derives the endpoint angle from the rendered leaving segment', () => {
      const { bond, renderer } = setupSideConnectionBond();
      renderer.show();

      // Between-rows at rest: leaves the start monomer downward and enters
      // the end monomer from above (leaving vector upward at the end).
      expect(
        renderer.getSideConnectionEndpointAngle(bond.firstMonomer),
      ).toBeCloseTo(-Math.PI / 2, 10);
      expect(
        renderer.getSideConnectionEndpointAngle(
          bond.secondMonomer as SideChainRoutePlan['endMonomer'],
        ),
      ).toBeCloseTo(Math.PI / 2, 10);
    });

    function extractVerticalLegX(path: string, excludeXs: number[]) {
      const points: { x: number; y: number }[] = [];
      for (const match of path.matchAll(/[MLQ]\s*(-?[\d.]+),(-?[\d.]+)/g)) {
        points.push({ x: Number(match[1]), y: Number(match[2]) });
      }
      const distinct = points.filter(
        (point, index) =>
          index === 0 ||
          point.x !== points[index - 1].x ||
          point.y !== points[index - 1].y,
      );
      let bestX: number | undefined;
      let bestSpan = 0;
      let runStart = 0;
      for (let i = 1; i <= distinct.length; i++) {
        const sameX =
          i < distinct.length && distinct[i].x === distinct[runStart].x;
        if (!sameX) {
          const x = distinct[runStart].x;
          const span = Math.abs(distinct[i - 1].y - distinct[runStart].y);
          const excluded = excludeXs.some(
            (excludeX) => Math.abs(excludeX - x) < 1e-6,
          );
          if (!excluded && span > bestSpan) {
            bestSpan = span;
            bestX = x;
          }
          runStart = i;
        }
      }
      return bestX;
    }

    it('keeps the vertical corridor anchored when startMonomer is dragged horizontally', () => {
      createPolymerEditorCanvas();
      const bond = getFinishedPolymerBond(0, 0, 3, 3);
      bond.firstMonomer.setBond(AttachmentPointName.R3, bond);
      bond.secondMonomer?.setBond(AttachmentPointName.R3, bond);
      bond.moveToLinkedEntities();

      const columnMonomer = new Peptide(peptideMonomerItem);
      columnMonomer.moveAbsolute(new Vec2(1.5, 1.5));

      const initialMatrix = new Matrix<Cell>();
      initialMatrix.set(0, 0, new Cell(null, [], 0, 0, bond.firstMonomer));
      initialMatrix.set(1, 1, new Cell(null, [], 1, 1, columnMonomer));
      initialMatrix.set(
        2,
        2,
        new Cell(null, [], 2, 2, bond.secondMonomer as Cell['monomer']),
      );
      const canvasMatrix = new CanvasMatrix(new ChainsCollection(), {
        initialMatrix,
      });
      const plan = canvasMatrix.polymerBondToRoutePlan.get(bond);
      expect(plan?.kind).toBe('between-rows');
      expect(plan?.verticalLane).toBeDefined();

      const renderer = new SnakeModePolymerBondRenderer(bond);
      setEditorInstance({
        mode: { modeName: 'snake-layout-mode' },
        canvas: document.body,
        drawingEntitiesManager: { canvasMatrix },
      } as unknown as CoreEditor);

      renderer.show();
      const startCanvasXBefore = Coordinates.modelToCanvas(
        bond.firstMonomer.position,
      ).x;
      const endCanvasX = Coordinates.modelToCanvas(
        bond.secondMonomer?.position as Vec2,
      ).x;
      const verticalLegXBefore = extractVerticalLegX(
        renderer.bodyElement?.attr('d') ?? '',
        [startCanvasXBefore, endCanvasX],
      );
      expect(verticalLegXBefore).toBeDefined();

      const columnCanvasX = Coordinates.modelToCanvas(columnMonomer.position).x;
      const widthOf = (monomer: typeof bond.firstMonomer) => {
        const width = monomer.renderer?.monomerSize.width;
        return width && width > 0 ? width : 32;
      };
      const maxHalfWidth =
        Math.max(widthOf(bond.firstMonomer), widthOf(bond.secondMonomer!)) / 2;
      expect(verticalLegXBefore).toBeCloseTo(
        columnCanvasX + maxHalfWidth + 4,
        6,
      );

      bond.firstMonomer.moveAbsolute(new Vec2(1, 0));
      bond.moveToLinkedEntities();
      expect(() => renderer.moveStart()).not.toThrow();

      const startCanvasXAfter = Coordinates.modelToCanvas(
        bond.firstMonomer.position,
      ).x;
      expect(startCanvasXAfter).not.toBe(startCanvasXBefore);
      const verticalLegXAfter = extractVerticalLegX(
        renderer.bodyElement?.attr('d') ?? '',
        [startCanvasXAfter, endCanvasX],
      );
      expect(verticalLegXAfter).toBe(verticalLegXBefore);
    });

    it('rotates and restores side-chain bond paths cleanly', () => {
      createPolymerEditorCanvas();
      const bond = getFinishedPolymerBond(0, 0, 1.5, 1.5);
      bond.firstMonomer.setBond(AttachmentPointName.R3, bond);
      bond.secondMonomer?.setBond(AttachmentPointName.R3, bond);
      bond.moveToLinkedEntities();

      const manager = new DrawingEntitiesManager();
      manager.monomers.set(bond.firstMonomer.id, bond.firstMonomer);
      if (bond.secondMonomer) {
        manager.monomers.set(bond.secondMonomer.id, bond.secondMonomer);
      }
      manager.polymerBonds.set(bond.id, bond);

      const initialMatrix = new Matrix<Cell>();
      initialMatrix.set(0, 0, new Cell(null, [], 0, 0, bond.firstMonomer));
      initialMatrix.set(
        1,
        1,
        new Cell(null, [], 1, 1, bond.secondMonomer as Cell['monomer']),
      );
      manager.canvasMatrix = new CanvasMatrix(new ChainsCollection(), {
        initialMatrix,
      });

      bond.firstMonomer.selected = true;
      if (bond.secondMonomer) {
        bond.secondMonomer.selected = true;
      }

      const renderer = new SnakeModePolymerBondRenderer(bond);
      setEditorInstance({
        mode: { modeName: 'snake-layout-mode' },
        canvas: document.body,
        drawingEntitiesManager: manager,
      } as unknown as CoreEditor);

      renderer.show();
      const originalD = renderer.bodyElement?.attr('d') ?? '';
      expect(originalD).toContain('Q ');

      const renderersManagerStub = {
        redrawDrawingEntity: (entity: DrawingEntity) => {
          entity.baseRenderer?.remove();
          entity.baseRenderer?.show(undefined);
        },
        moveDrawingEntity: () => {},
        reinitializeViewModel: () => {},
        runPostRenderMethods: () => {},
        rerenderSGroups: () => {},
        rerenderRGroups: () => {},
      } as unknown as RenderersManager;

      const command = manager.rotateSelectedDrawingEntities(
        new Vec2(0.75, 0.75),
        90,
        false,
      );
      expect(() => command.execute(renderersManagerStub)).not.toThrow();

      const rotatedD = renderer.bodyElement?.attr('d') ?? '';
      expect(rotatedD).not.toBe(originalD);
      expect(rotatedD).not.toContain('NaN');
      expect(rotatedD).toContain('Q ');
      const rotatedEnd = Coordinates.modelToCanvas(bond.endPosition);
      expect(rotatedD.endsWith(`L ${rotatedEnd.x},${rotatedEnd.y}`)).toBe(true);
      expectNoBackwardsBends(rotatedD);

      expect(() => command.invert(renderersManagerStub)).not.toThrow();

      expect(bond.firstMonomer.position).toEqual(new Vec2(0, 0));
      expect(bond.secondMonomer?.position).toEqual(new Vec2(1.5, 1.5));
      expect(renderer.bodyElement?.attr('d')).toBe(originalD);
    });

    it('falls back to PI/2 when no route plan exists', () => {
      const { bond, renderer } = setupSideConnectionBond();
      const editor = provideEditorInstance();
      (
        editor.drawingEntitiesManager.canvasMatrix as unknown as {
          polymerBondToRoutePlan: Map<unknown, unknown>;
        }
      ).polymerBondToRoutePlan = new Map();

      expect(renderer.getSideConnectionEndpointAngle(bond.firstMonomer)).toBe(
        Math.PI / 2,
      );
    });
  });
});
