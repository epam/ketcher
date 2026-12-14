import { vi } from 'vitest';
import { CoreEditor, MACROMOLECULES_BOND_TYPES } from 'application/editor';
import { type BaseMonomer, Vec2 } from 'domain/entities';
import { Nucleotide } from 'domain/entities/Nucleotide';
import { AttachmentPointName } from 'domain/types';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../helpers/dom';

global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

SVGElement.prototype.getBBox = vi.fn().mockReturnValue({
  x: 0,
  y: 0,
  width: 12,
  height: 12,
});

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

const createNucleotideNode = (baseName: string, position: Vec2) => {
  const creationResult = Nucleotide.createOnCanvas(baseName, position);

  if (!creationResult) {
    throw new Error(`Nucleotide ${baseName} could not be created`);
  }

  return creationResult.node;
};

describe('recalculateAntisenseChains with multiple hydrogen bonds', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;

  const createHydrogenBond = (
    firstMonomer: BaseMonomer,
    secondMonomer: BaseMonomer,
  ) => {
    editor.drawingEntitiesManager.createPolymerBond(
      firstMonomer,
      secondMonomer,
      AttachmentPointName.HYDROGEN,
      AttachmentPointName.HYDROGEN,
      MACROMOLECULES_BOND_TYPES.HYDROGEN,
    );
  };

  // RNA1{P.R(C)} and RNA2{R(U)P.R(U)P}
  const createChains = () => {
    const cytosine = createNucleotideNode('C', new Vec2(0, 0));
    const firstUracil = createNucleotideNode('U', new Vec2(0, 10));
    const secondUracil = createNucleotideNode('U', new Vec2(6, 10));

    editor.drawingEntitiesManager.createPolymerBond(
      firstUracil.phosphate,
      secondUracil.sugar,
      AttachmentPointName.R2,
      AttachmentPointName.R1,
    );

    return { cytosine, firstUracil, secondUracil };
  };

  const getAntisenseMonomers = () =>
    [...editor.drawingEntitiesManager.monomers.values()].filter(
      (monomer) => monomer.monomerItem.isAntisense,
    );

  beforeEach(async () => {
    canvas = createPolymerEditorCanvas();
    stubCanvasDimensions(canvas);
    editor = new CoreEditor({
      canvas,
      theme: {},
      renderersContainer: createRenderersManager(),
    });
    await editor.ensureDefaultMonomersLibraryLoaded();
  });

  afterEach(() => {
    canvas.remove();
  });

  it('does not mark a chain as antisense when its base has two hydrogen bonds', () => {
    const { cytosine, firstUracil, secondUracil } = createChains();

    createHydrogenBond(cytosine.rnaBase, firstUracil.rnaBase);
    createHydrogenBond(cytosine.rnaBase, secondUracil.rnaBase);
    expect(cytosine.rnaBase.hydrogenBonds).toHaveLength(2);

    editor.drawingEntitiesManager.recalculateAntisenseChains();

    expect(getAntisenseMonomers()).toHaveLength(0);
  });

  it('marks the chain as antisense when its base has a single hydrogen bond (control)', () => {
    const { cytosine, firstUracil } = createChains();

    createHydrogenBond(cytosine.rnaBase, firstUracil.rnaBase);
    expect(cytosine.rnaBase.hydrogenBonds).toHaveLength(1);

    editor.drawingEntitiesManager.recalculateAntisenseChains();

    const antisenseMonomers = getAntisenseMonomers();

    expect(antisenseMonomers).toEqual(
      expect.arrayContaining([
        cytosine.sugar,
        cytosine.rnaBase,
        cytosine.phosphate,
      ]),
    );
  });
});
