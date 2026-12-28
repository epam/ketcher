import { provideEditorInstance } from 'application/editor/editorSingleton';
import { CoreEditor, EditorHistory } from 'application/editor';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { Nucleotide } from 'domain/entities/Nucleotide';
import type { RNABase } from 'domain/entities/RNABase';
import { Vec2 } from 'domain/entities';
import { AttachmentPointName } from 'domain/types';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../helpers/dom';

// Verifies DrawingEntitiesManager.createAntisenseChainForMonomers (the
// node-selection-agnostic core extracted out of createAntisenseChain, see
// #12250 task 5.1): given an explicit monomer list, it must build the same
// antisense pairing createAntisenseChain builds from a live-canvas
// selection -- without reading `.selected` at all.

const testRenderTheme = {
  monomer: {
    color: {
      X: { regular: 'yellow' },
      R: { regular: 'yellow' },
      P: { regular: 'yellow' },
    },
  },
};

globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

SVGElement.prototype.getBBox = vi
  .fn()
  .mockReturnValue({ x: 0, y: 0, width: 12, height: 12 });

const stubCanvasDimensions = (canvas: SVGSVGElement) => {
  Object.defineProperty(canvas, 'width', {
    configurable: true,
    value: { baseVal: { value: 500 } },
  });
  Object.defineProperty(canvas, 'height', {
    configurable: true,
    value: { baseVal: { value: 500 } },
  });
};

const createNucleotideNode = (base: string, position: Vec2) => {
  const created = Nucleotide.createOnCanvas(
    provideEditorInstance(),
    base,
    position,
  );

  if (!created) {
    throw new Error(`Fixture setup failed: nucleotide ${base} not created`);
  }

  return created.node;
};

describe('DrawingEntitiesManager.createAntisenseChainForMonomers (#12250)', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;

  beforeEach(async () => {
    canvas = createPolymerEditorCanvas();
    stubCanvasDimensions(canvas);
    editor = new CoreEditor({
      canvas,
      theme: {},
      renderersContainer: createRenderersManager(testRenderTheme),
    });
    await editor.ensureDefaultMonomersLibraryLoaded();
  });

  afterEach(() => {
    EditorHistory.getInstance(editor).destroy();
    canvas.remove();
  });

  it('builds antisense partners for an explicit monomer list, with nothing selected', () => {
    const drawingEntitiesManager = editor.drawingEntitiesManager;
    const senseNucleotides = ['A', 'C'].map((base, index) =>
      createNucleotideNode(base, new Vec2(index * 1.6, 0)),
    );

    drawingEntitiesManager.createPolymerBond(
      senseNucleotides[0].phosphate,
      senseNucleotides[1].sugar,
      AttachmentPointName.R2,
      AttachmentPointName.R1,
    );

    const senseMonomers = senseNucleotides.flatMap(
      (nucleotide) => nucleotide.monomers,
    );
    // Nothing on the canvas is selected -- the explicit monomer list alone
    // must drive which nodes get an antisense partner.
    expect(senseMonomers.every((monomer) => !monomer.selected)).toBe(true);

    drawingEntitiesManager.createAntisenseChainForMonomers(
      senseMonomers,
      false,
      { isLiveCanvas: false },
    );

    const antisenseLabels = senseNucleotides.map((senseNucleotide) => {
      const antisenseBase =
        senseNucleotide.rnaBase.hydrogenBonds[0]?.getAnotherMonomer(
          senseNucleotide.rnaBase,
        ) as RNABase | undefined;

      return antisenseBase?.label;
    });

    // A pairs with U, C pairs with G.
    expect(antisenseLabels).toEqual(['U', 'G']);
  });

  it('builds no antisense chain when the given monomer list is empty', () => {
    const drawingEntitiesManager = editor.drawingEntitiesManager;
    const senseNucleotides = ['A'].map((base, index) =>
      createNucleotideNode(base, new Vec2(index * 1.6, 0)),
    );

    const monomerCountBefore = drawingEntitiesManager.monomers.size;

    drawingEntitiesManager.createAntisenseChainForMonomers([], false, {
      isLiveCanvas: false,
    });

    expect(senseNucleotides[0].rnaBase.hydrogenBonds.length).toBe(0);
    expect(drawingEntitiesManager.monomers.size).toBe(monomerCountBefore);
  });

  it('builds the antisense chain into a standalone manager without touching the live canvas', () => {
    const liveManager = editor.drawingEntitiesManager;
    // Something is already on the live canvas; it must be untouched by a
    // build against an unrelated standalone manager below.
    createNucleotideNode('A', new Vec2(0, 0));
    const liveMonomerCountBefore = liveManager.monomers.size;
    const livePolymerBondCountBefore = liveManager.polymerBonds.size;

    const standaloneManager = new DrawingEntitiesManager();
    const standaloneSense = Nucleotide.createOnCanvas(
      {
        monomersLibrary: editor.monomersLibrary,
        drawingEntitiesManager: standaloneManager,
      },
      'A',
      new Vec2(10, 10),
    );

    if (!standaloneSense) {
      throw new Error(
        'Fixture setup failed: standalone nucleotide not created',
      );
    }

    standaloneManager.createAntisenseChainForMonomers(
      standaloneSense.node.monomers,
      false,
      { isLiveCanvas: false },
    );

    // The duplex was built on the standalone manager...
    expect(standaloneSense.node.rnaBase.hydrogenBonds.length).toBe(1);
    // ...and the live canvas gained nothing.
    expect(liveManager.monomers.size).toBe(liveMonomerCountBefore);
    expect(liveManager.polymerBonds.size).toBe(livePolymerBondCountBefore);
  });
});
