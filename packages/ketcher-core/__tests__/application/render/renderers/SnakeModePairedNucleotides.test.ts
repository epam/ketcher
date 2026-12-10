import {
  CoreEditor,
  EditorHistory,
  FlexMode,
  SnakeMode,
} from 'application/editor';
import { resetEditorInstance } from 'application/editor/editorSingleton';
import { MACROMOLECULES_BOND_TYPES } from 'application/editor/tools/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import { SnakeModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/SnakeModePolymerBondRenderer';
import { KetAmbiguousMonomerTemplateSubType } from 'application/formatters/types/ket';
import { Nucleotide } from 'domain/entities/Nucleotide';
import { RNABase } from 'domain/entities/RNABase';
import { getRnaPartLibraryItem } from 'domain/helpers/rna';
import { KetMonomerClass } from 'domain/constants/monomers';
import { HydrogenBond } from 'domain/entities/HydrogenBond';
import { Vec2 } from 'domain/entities';
import { replaceMonomer } from 'domain/entities/DrawingEntitiesManager.replaceMonomer';
import { getRnaBaseFromSugar } from 'domain/helpers/monomers';
import { areSingleNucleotidesPairedAtBaseAndPhosphate } from 'domain/helpers/chains';
import { Chain } from 'domain/entities/monomer-chains/Chain';
import { AttachmentPointName } from 'domain/types';
import { coreEditorTheme, polymerEditorTheme } from '../../../mock-data';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';

describe('Snake mode paired single nucleotides', () => {
  let editor: CoreEditor;
  let canvas: SVGSVGElement;
  let originalGetBBox: PropertyDescriptor | undefined;

  beforeEach(async () => {
    vi.stubGlobal(
      'ResizeObserver',
      vi.fn().mockImplementation(() => ({
        observe: vi.fn(),
        unobserve: vi.fn(),
        disconnect: vi.fn(),
      })),
    );
    originalGetBBox = Object.getOwnPropertyDescriptor(
      SVGElement.prototype,
      'getBBox',
    );
    Object.defineProperty(SVGElement.prototype, 'getBBox', {
      configurable: true,
      value: vi.fn().mockReturnValue({ x: 0, y: 0, width: 12, height: 12 }),
    });
    canvas = createPolymerEditorCanvas();
    for (const dimension of ['width', 'height']) {
      Object.defineProperty(canvas, dimension, {
        configurable: true,
        value: { baseVal: { value: 500 } },
      });
    }
    editor = new CoreEditor({
      canvas,
      theme: coreEditorTheme,
      renderersContainer: createRenderersManager({
        ...polymerEditorTheme,
        monomer: {
          color: {
            ...polymerEditorTheme.monomer.color,
            R: { regular: 'blue' },
            P: { regular: 'pink' },
          },
        },
      }),
      mode: new FlexMode(),
    });
    await editor.ensureDefaultMonomersLibraryLoaded();
  });

  afterEach(() => {
    EditorHistory.getInstance(editor).destroy();
    resetEditorInstance();
    vi.unstubAllGlobals();
    if (originalGetBBox) {
      Object.defineProperty(SVGElement.prototype, 'getBBox', originalGetBBox);
    } else {
      Reflect.deleteProperty(SVGElement.prototype, 'getBBox');
    }
    canvas.remove();
  });

  it('reuses the leftmost monomer edge and refreshes it after movement', () => {
    const nucleotide = Nucleotide.createOnCanvas('A', new Vec2(0, 0));
    if (!nucleotide) throw new Error('Unable to create nucleotide fixture');
    const manager = editor.drawingEntitiesManager;
    const renderers = editor.renderersContainer;
    renderers.update(nucleotide.modelChanges);
    const scans = vi.spyOn(manager.monomers, 'values');

    try {
      const originalEdge = renderers.leftmostMonomerEdge;
      expect(Number.isFinite(originalEdge)).toBe(true);
      expect(renderers.leftmostMonomerEdge).toBe(originalEdge);
      expect(scans).toHaveBeenCalledTimes(1);

      renderers.update(
        manager.createDrawingEntityMovingCommand(
          nucleotide.node.sugar,
          new Vec2(-10, 0),
        ),
      );
      scans.mockClear();

      const movedEdge = renderers.leftmostMonomerEdge;
      expect(movedEdge).toBeLessThan(originalEdge);
      expect(movedEdge).toBe(
        nucleotide.node.sugar.renderer?.scaledMonomerPosition.x,
      );
      expect(renderers.leftmostMonomerEdge).toBe(movedEdge);
      expect(scans).toHaveBeenCalledTimes(1);

      const moveBack = manager.moveMonomer(
        nucleotide.node.sugar,
        new Vec2(0, 0),
      );
      moveBack.operations[0].execute(renderers);
      expect(renderers.leftmostMonomerEdge).toBe(originalEdge);
      moveBack.operations[0].invert(renderers);
      expect(renderers.leftmostMonomerEdge).toBe(movedEdge);
    } finally {
      scans.mockRestore();
    }
  });

  it('keeps regular strand alignment when only the bases are paired', () => {
    const sense = Nucleotide.createOnCanvas('A', new Vec2(0, 0));
    const antisense = Nucleotide.createOnCanvas('A', new Vec2(4, 4));
    if (!sense || !antisense) {
      throw new Error('Unable to create nucleotide fixtures');
    }
    const manager = editor.drawingEntitiesManager;
    editor.renderersContainer.update(sense.modelChanges);
    editor.renderersContainer.update(antisense.modelChanges);
    editor.renderersContainer.update(
      manager.createPolymerBond(
        sense.node.rnaBase,
        antisense.node.rnaBase,
        AttachmentPointName.R1,
        AttachmentPointName.R1,
        MACROMOLECULES_BOND_TYPES.HYDROGEN,
      ),
    );
    editor.setMode(new SnakeMode());
    editor.renderersContainer.update(manager.applySnakeLayout(true));

    expect(antisense.node.rnaBase.position.x).toBeCloseTo(
      sense.node.rnaBase.position.x,
    );
  });

  it.each([
    [false, false, false],
    [true, false, false],
    [false, true, false],
    [true, true, true],
  ])(
    'allows facing phosphate routing only with both pairs (bases: %s, phosphates: %s)',
    (pairBases, pairPhosphates, expected) => {
      const sense = Nucleotide.createOnCanvas('A', new Vec2(0, 0));
      const antisense = Nucleotide.createOnCanvas('A', new Vec2(4, 4));
      if (!sense || !antisense) {
        throw new Error('Unable to create nucleotide fixtures');
      }
      const manager = editor.drawingEntitiesManager;
      editor.renderersContainer.update(sense.modelChanges);
      editor.renderersContainer.update(antisense.modelChanges);
      if (pairBases) {
        editor.renderersContainer.update(
          manager.createPolymerBond(
            sense.node.rnaBase,
            antisense.node.rnaBase,
            AttachmentPointName.R1,
            AttachmentPointName.R1,
            MACROMOLECULES_BOND_TYPES.HYDROGEN,
          ),
        );
      }
      if (pairPhosphates) {
        editor.renderersContainer.update(
          manager.createPolymerBond(
            sense.node.phosphate,
            antisense.node.phosphate,
            AttachmentPointName.R1,
            AttachmentPointName.R1,
            MACROMOLECULES_BOND_TYPES.HYDROGEN,
          ),
        );
      }
      const first = new Chain(sense.node.sugar);
      const second = new Chain(antisense.node.sugar);
      expect(areSingleNucleotidesPairedAtBaseAndPhosphate(first, second)).toBe(
        expected,
      );
      expect(areSingleNucleotidesPairedAtBaseAndPhosphate(second, first)).toBe(
        expected,
      );
      expect(
        areSingleNucleotidesPairedAtBaseAndPhosphate(undefined, second),
      ).toBe(false);
      expect(
        areSingleNucleotidesPairedAtBaseAndPhosphate(first, undefined),
      ).toBe(false);
      expect(areSingleNucleotidesPairedAtBaseAndPhosphate(first, first)).toBe(
        false,
      );
      expect(
        areSingleNucleotidesPairedAtBaseAndPhosphate(
          new Chain(sense.node.rnaBase),
          second,
        ),
      ).toBe(false);
      expect(
        areSingleNucleotidesPairedAtBaseAndPhosphate(
          first,
          new Chain(antisense.node.rnaBase),
        ),
      ).toBe(false);
    },
  );

  it('keeps phosphate-only links on the outer route even when a facing route would fit', () => {
    const sense = Nucleotide.createOnCanvas('A', new Vec2(0, 0));
    const antisense = Nucleotide.createOnCanvas('A', new Vec2(4, 4));
    if (!sense || !antisense) {
      throw new Error('Unable to create nucleotide fixtures');
    }
    const manager = editor.drawingEntitiesManager;
    editor.renderersContainer.update(sense.modelChanges);
    editor.renderersContainer.update(antisense.modelChanges);
    editor.renderersContainer.update(
      manager.createPolymerBond(
        sense.node.phosphate,
        antisense.node.phosphate,
        AttachmentPointName.R1,
        AttachmentPointName.R1,
        MACROMOLECULES_BOND_TYPES.HYDROGEN,
      ),
    );
    editor.setMode(new SnakeMode());
    editor.renderersContainer.update(manager.applySnakeLayout(true));
    antisense.node.phosphate.selected = true;
    editor.renderersContainer.update(
      manager.moveSelectedDrawingEntities(
        new Vec2(
          sense.node.phosphate.position.x +
            2 -
            antisense.node.phosphate.position.x,
          sense.node.phosphate.position.y +
            2 -
            antisense.node.phosphate.position.y,
        ),
      ),
    );
    const bond = [...manager.polymerBonds.values()].find(
      (bond) => bond instanceof HydrogenBond,
    );
    const renderer = bond?.renderer;
    if (!(renderer instanceof SnakeModePolymerBondRenderer)) {
      throw new TypeError('Missing Snake phosphate bond renderer');
    }
    expect(renderer.getSideConnectionEndpointAngle(sense.node.phosphate)).toBe(
      Math.PI,
    );
    expect(
      renderer.getSideConnectionEndpointAngle(antisense.node.phosphate),
    ).toBe(Math.PI);
    const end = antisense.node.phosphate.renderer;
    if (!end) throw new Error('Missing phosphate renderer');
    expect(
      renderer.bodyElement
        ?.attr('d')
        ?.endsWith(
          `L ${end.scaledMonomerPosition.x + end.monomerSize.width},${end.center.y}`,
        ),
    ).toBe(true);
  });

  const verifyPhosphateMovement = (
    sense: NonNullable<ReturnType<typeof Nucleotide.createOnCanvas>>,
    antisense: NonNullable<ReturnType<typeof Nucleotide.createOnCanvas>>,
    renderer: SnakeModePolymerBondRenderer,
    path: string | undefined,
    startX: number,
    dx: number,
    dy: number,
  ) => {
    const manager = editor.drawingEntitiesManager;
    const senseRenderer = sense.node.phosphate.renderer;
    const antisenseRenderer = antisense.node.phosphate.renderer;
    if (!senseRenderer || !antisenseRenderer) {
      throw new Error('Missing phosphate renderer');
    }
    antisense.node.phosphate.selected = true;
    const move = manager.moveSelectedDrawingEntities(
      new Vec2(
        sense.node.phosphate.position.x +
          dx -
          antisense.node.phosphate.position.x,
        sense.node.phosphate.position.y +
          dy -
          antisense.node.phosphate.position.y,
      ),
    );
    editor.renderersContainer.update(move);
    const movedPath = renderer.bodyElement?.attr('d');
    const facing = Math.abs(dx) === 2 && Math.abs(dy) === 2;
    if (facing) {
      const side = Math.sign(dx);
      const start =
        senseRenderer.scaledMonomerPosition.x +
        (side === 1 ? senseRenderer.monomerSize.width : 0);
      const end =
        antisenseRenderer.scaledMonomerPosition.x +
        (side === -1 ? antisenseRenderer.monomerSize.width : 0);
      const startY = senseRenderer.center.y;
      const endY = antisenseRenderer.center.y;
      const turnX = (start + end) / 2;
      const vertical = Math.sign(dy);
      expect(movedPath).toBe(
        `M ${start},${startY} L ${turnX - side * 5},${startY} q ${side * 5},0 ${side * 5},${vertical * 5} L ${turnX},${endY - vertical * 5} q 0,${vertical * 5} ${side * 5},${vertical * 5} L ${end},${endY}`,
      );
      expect(
        renderer.getSideConnectionEndpointAngle(sense.node.phosphate),
      ).toBe(side === 1 ? Math.PI : 0);
      expect(
        renderer.getSideConnectionEndpointAngle(antisense.node.phosphate),
      ).toBe(side === 1 ? 0 : Math.PI);
    } else {
      expect(
        renderer.getSideConnectionEndpointAngle(sense.node.phosphate),
      ).toBe(Math.PI);
      expect(
        renderer.getSideConnectionEndpointAngle(antisense.node.phosphate),
      ).toBe(Math.PI);
      expect(movedPath?.match(/q /g)).toHaveLength(Math.abs(dy) < 0.25 ? 4 : 2);
    }
    if (dy === 0) {
      expect(movedPath).toContain(
        `M ${startX},${senseRenderer.center.y} L ${startX},${senseRenderer.center.y} q 3.5,0 3.5,-3.5`,
      );
    }
    move.invert(editor.renderersContainer);
    expect(renderer.bodyElement?.attr('d')).toBe(path);
    move.execute(editor.renderersContainer);
    expect(renderer.bodyElement?.attr('d')).toBe(movedPath);
    move.invert(editor.renderersContainer);
  };

  it.each([false, true])(
    'staggers paired strands and routes phosphate gaps when the sense base is ambiguous: %s',
    (ambiguous) => {
      const sense = Nucleotide.createOnCanvas('A', new Vec2(0, 0));
      const antisense = Nucleotide.createOnCanvas('A', new Vec2(4, 4));
      if (!sense || !antisense) {
        throw new Error('Unable to create nucleotide fixtures');
      }
      const manager = editor.drawingEntitiesManager;
      editor.renderersContainer.update(sense.modelChanges);
      editor.renderersContainer.update(antisense.modelChanges);
      if (ambiguous) {
        const guanine = getRnaPartLibraryItem(
          editor,
          'G',
          KetMonomerClass.Base,
        );
        if (!guanine) throw new Error('Unable to find guanine');
        const replacement = replaceMonomer(manager, sense.node.rnaBase, {
          id: 'A-or-G',
          label: 'R',
          isAmbiguous: true,
          subtype: KetAmbiguousMonomerTemplateSubType.ALTERNATIVES,
          options: [{ templateId: 'A' }, { templateId: 'G' }],
          monomers: [sense.node.rnaBase, new RNABase(guanine)],
        });
        editor.renderersContainer.update(replacement);
      }
      const senseBase = getRnaBaseFromSugar(sense.node.sugar);
      if (!senseBase) throw new Error('Unable to find the sense base');
      const baseConnection = manager.createPolymerBond(
        senseBase,
        antisense.node.rnaBase,
        AttachmentPointName.R1,
        AttachmentPointName.R1,
        MACROMOLECULES_BOND_TYPES.HYDROGEN,
      );
      const phosphateConnection = manager.createPolymerBond(
        sense.node.phosphate,
        antisense.node.phosphate,
        AttachmentPointName.R1,
        AttachmentPointName.R1,
        MACROMOLECULES_BOND_TYPES.HYDROGEN,
      );
      editor.renderersContainer.update(baseConnection);
      editor.renderersContainer.update(phosphateConnection);
      editor.setMode(new SnakeMode());
      const originalPositions = [...manager.monomers.values()].map(
        (monomer) => new Vec2(monomer.position),
      );
      const command = manager.applySnakeLayout(true);
      editor.renderersContainer.update(command);
      const laidOutPositions = [...manager.monomers.values()].map(
        (monomer) => new Vec2(monomer.position),
      );
      command.invert(editor.renderersContainer);
      expect(
        [...manager.monomers.values()].map((monomer) => monomer.position),
      ).toEqual(originalPositions);
      command.execute(editor.renderersContainer);
      expect(
        [...manager.monomers.values()].map((monomer) => monomer.position),
      ).toEqual(laidOutPositions);

      const sensePosition = Coordinates.modelToCanvas(
        sense.node.phosphate.position,
      );
      const antisensePosition = Coordinates.modelToCanvas(
        antisense.node.phosphate.position,
      );
      expect(antisensePosition.x - sensePosition.x).toBeCloseTo(42);
      expect(
        Coordinates.modelToCanvas(antisense.node.sugar.position).x -
          Coordinates.modelToCanvas(sense.node.sugar.position).x,
      ).toBeCloseTo(162);
      expect(
        Coordinates.modelToCanvas(antisense.node.rnaBase.position).x -
          Coordinates.modelToCanvas(senseBase.position).x,
      ).toBeCloseTo(162);
      const phosphateBond = [...manager.polymerBonds.values()].find(
        (bond) =>
          bond instanceof HydrogenBond &&
          bond.firstMonomer === sense.node.phosphate,
      );
      const renderer = phosphateBond?.renderer;
      if (!(renderer instanceof SnakeModePolymerBondRenderer)) {
        throw new TypeError('Missing Snake phosphate bond renderer');
      }
      const path = renderer.bodyElement?.attr('d');
      expect(path).toBeDefined();
      const senseRenderer = sense.node.phosphate.renderer;
      const antisenseRenderer = antisense.node.phosphate.renderer;
      if (!senseRenderer || !antisenseRenderer)
        throw new Error('Missing phosphate renderer');
      const startX =
        senseRenderer.scaledMonomerPosition.x + senseRenderer.monomerSize.width;
      const endX = antisenseRenderer.scaledMonomerPosition.x;
      const startY = senseRenderer.center.y;
      const endY = antisenseRenderer.center.y;
      const turnX = (startX + endX) / 2;
      expect(path).toBe(
        `M ${startX},${startY} L ${turnX - 5},${startY} q 5,0 5,5 L ${turnX},${endY - 5} q 0,5 5,5 L ${endX},${endY}`,
      );
      expect(
        renderer.getSideConnectionEndpointAngle(sense.node.phosphate),
      ).toBe(Math.PI);
      expect(
        renderer.getSideConnectionEndpointAngle(antisense.node.phosphate),
      ).toBe(0);

      for (const [dx, dy] of [
        [2, 2],
        [-2, 2],
        [2, -2],
        [0.1, 2],
        [2, 0.1],
        [(senseRenderer.monomerSize.width + 7) / 40, 0],
      ]) {
        verifyPhosphateMovement(
          sense,
          antisense,
          renderer,
          path,
          startX,
          dx,
          dy,
        );
      }
      expect(manager.monomers.size).toBe(6);
      expect(manager.polymerBonds.size).toBe(6);

      const matrix = manager.canvasMatrix;
      if (!matrix) throw new Error('Missing Snake canvas matrix');
      const chainMapGetter = vi.spyOn(
        matrix.chainsCollection,
        'monomerToChain',
        'get',
      );
      try {
        renderer.getSideConnectionEndpointAngle(sense.node.phosphate);
        renderer.getSideConnectionEndpointAngle(antisense.node.phosphate);
        renderer.show();
        expect(renderer.bodyElement?.attr('d')).toBe(path);
        expect(chainMapGetter).not.toHaveBeenCalled();
      } finally {
        chainMapGetter.mockRestore();
      }
    },
  );
});
