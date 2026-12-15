import { CoreEditor } from 'application/editor';
import {
  KetMonomerClass,
  RNA_DNA_NON_MODIFIED_PART,
} from 'domain/constants/monomers';
import { type BaseMonomer, Vec2 } from 'domain/entities';
import { Chem } from 'domain/entities/Chem';
import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import { LinkerSequenceNode } from 'domain/entities/LinkerSequenceNode';
import { MonomerSequenceNode } from 'domain/entities/MonomerSequenceNode';
import { Nucleoside } from 'domain/entities/Nucleoside';
import { Nucleotide } from 'domain/entities/Nucleotide';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import { SequenceNodeRendererFactory } from 'application/render/renderers/sequence/SequenceNodeRendererFactory';
import { getRnaPartLibraryItem } from 'domain/helpers/rna';
import { AttachmentPointName } from 'domain/types';
import type { AmbiguousMonomerType } from 'domain/types';
import { KetAmbiguousMonomerTemplateSubType } from 'application/formatters/types/ket';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';

globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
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

const UNSPLIT_NUCLEOTIDE_ALIAS = '5hMedC';
const CHEM_ALIAS = '4aPEGMal';

describe('Chain phosphate nodes', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;

  const addPhosphate = (x: number) => {
    const libraryItem = getRnaPartLibraryItem(
      editor,
      RNA_DNA_NON_MODIFIED_PART.PHOSPHATE,
    );

    if (!libraryItem) {
      throw new Error('Phosphate library item not found');
    }

    return editor.drawingEntitiesManager.addMonomer(libraryItem, new Vec2(x, 0))
      .operations[0].monomer as BaseMonomer;
  };

  const addUnsplitNucleotide = (x: number) => {
    const libraryItem = editor.monomersLibrary.find(
      (item) =>
        item.label === UNSPLIT_NUCLEOTIDE_ALIAS &&
        item.props?.MonomerClass === KetMonomerClass.RNA,
    );

    if (!libraryItem) {
      throw new Error('Unsplit nucleotide library item not found');
    }

    return editor.drawingEntitiesManager.addMonomer(libraryItem, new Vec2(x, 0))
      .operations[0].monomer as BaseMonomer;
  };

  const addChem = (x: number) => {
    const libraryItem = editor.monomersLibrary.find(
      (item) =>
        item.label === CHEM_ALIAS &&
        item.props?.MonomerClass === KetMonomerClass.CHEM,
    );

    if (!libraryItem) {
      throw new Error('Chem library item not found');
    }

    return editor.drawingEntitiesManager.addMonomer(libraryItem, new Vec2(x, 0))
      .operations[0].monomer as BaseMonomer;
  };

  const createChemPhosphate = (x: number) => {
    const chemLibraryItem = editor.monomersLibrary.find(
      (item) =>
        item.label === CHEM_ALIAS &&
        item.props?.MonomerClass === KetMonomerClass.CHEM,
    );

    if (!chemLibraryItem || !('props' in chemLibraryItem)) {
      throw new Error('Chem library item not found');
    }

    return new Chem(
      {
        ...chemLibraryItem,
        label: 'P',
        props: {
          ...chemLibraryItem.props,
          MonomerName: 'P',
          MonomerNaturalAnalogCode: 'P',
          MonomerType: 'RNA',
        },
      },
      new Vec2(x, 0),
    );
  };

  const createAmbiguousPhosphate = (x: number) => {
    const monomers = [addPhosphate(x), addPhosphate(x + 1)];
    const variantMonomerItem: AmbiguousMonomerType = {
      id: 'ambiguous-phosphate',
      label: '%',
      isAmbiguous: true,
      subtype: KetAmbiguousMonomerTemplateSubType.ALTERNATIVES,
      options: monomers.map((_, index) => ({ templateId: String(index) })),
      monomers,
    };

    return new AmbiguousMonomer(variantMonomerItem, new Vec2(x, 0));
  };

  const addNucleoside = (x: number) => {
    const sugarLibraryItem = getRnaPartLibraryItem(
      editor,
      RNA_DNA_NON_MODIFIED_PART.SUGAR_RNA,
      KetMonomerClass.Sugar,
    );
    const baseLibraryItem = getRnaPartLibraryItem(
      editor,
      'A',
      KetMonomerClass.Base,
    );

    if (!sugarLibraryItem || !baseLibraryItem) {
      throw new Error('Sugar or base library item not found');
    }

    const sugar = editor.drawingEntitiesManager.addMonomer(
      sugarLibraryItem,
      new Vec2(x, 0),
    ).operations[0].monomer as BaseMonomer;
    const base = editor.drawingEntitiesManager.addMonomer(
      baseLibraryItem,
      new Vec2(x, 2),
    ).operations[0].monomer as BaseMonomer;

    editor.drawingEntitiesManager.createPolymerBond(
      sugar,
      base,
      AttachmentPointName.R3,
      AttachmentPointName.R1,
    );

    return sugar;
  };

  // Connects each monomer's R2 to the next monomer's R1
  const getChain = (...monomers: BaseMonomer[]) => {
    monomers.slice(1).forEach((monomer, index) => {
      editor.drawingEntitiesManager.createPolymerBond(
        monomers[index],
        monomer,
        AttachmentPointName.R2,
        AttachmentPointName.R1,
      );
    });

    return ChainsCollection.fromMonomers(monomers).chains[0];
  };

  const getNodes = (...monomers: BaseMonomer[]) => {
    const chain = getChain(...monomers);

    if (!chain) {
      throw new Error('Chain not found');
    }

    return chain.nodes;
  };

  beforeEach(async () => {
    canvas = createPolymerEditorCanvas();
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

  it('keeps a phosphate before an unsplit nucleotide as a phosphate', () => {
    const phosphate = addPhosphate(0);
    const nodes = getNodes(phosphate, addUnsplitNucleotide(2));

    expect(nodes[0]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[0].monomer).toBe(phosphate);
  });

  it('keeps a phosphate between unsplit nucleotides as a phosphate', () => {
    const phosphate = addPhosphate(2);
    const nodes = getNodes(
      addUnsplitNucleotide(0),
      phosphate,
      addUnsplitNucleotide(4),
    );

    expect(nodes[1]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[1].monomer).toBe(phosphate);
  });

  it('keeps a phosphate after an unsplit nucleotide as a phosphate', () => {
    const phosphate = addPhosphate(2);
    const nodes = getNodes(addUnsplitNucleotide(0), phosphate);

    expect(nodes[1]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[1].monomer).toBe(phosphate);
  });

  it('splits a group of terminal phosphates before an unsplit nucleotide into separate phosphate nodes', () => {
    const firstPhosphate = addPhosphate(0);
    const secondPhosphate = addPhosphate(2);
    const nodes = getNodes(
      firstPhosphate,
      secondPhosphate,
      addUnsplitNucleotide(4),
    );

    expect(nodes[0]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[0].monomer).toBe(firstPhosphate);
    expect(nodes[1]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[1].monomer).toBe(secondPhosphate);
    expect(nodes).toHaveLength(3);
  });

  it('splits a group of terminal phosphates after an unsplit nucleotide into separate phosphate nodes', () => {
    const firstPhosphate = addPhosphate(2);
    const secondPhosphate = addPhosphate(4);
    const nodes = getNodes(
      addUnsplitNucleotide(0),
      firstPhosphate,
      secondPhosphate,
    );

    expect(nodes[1]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[1].monomer).toBe(firstPhosphate);
    expect(nodes[2]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[2].monomer).toBe(secondPhosphate);
    expect(nodes).toHaveLength(3);
  });

  it('keeps a group of phosphates in the middle of a chain as one linker', () => {
    const firstPhosphate = addPhosphate(2);
    const secondPhosphate = addPhosphate(4);
    const nodes = getNodes(
      addUnsplitNucleotide(0),
      firstPhosphate,
      secondPhosphate,
      addUnsplitNucleotide(6),
    );

    expect(nodes[1]).toBeInstanceOf(LinkerSequenceNode);
    expect(nodes[1].monomers).toEqual([firstPhosphate, secondPhosphate]);
    expect(nodes).toHaveLength(3);
  });

  it('keeps a chem as a linker while splitting adjacent terminal phosphates', () => {
    const firstPhosphate = addPhosphate(0);
    const secondPhosphate = addPhosphate(2);
    const chem = addChem(4);
    const nodes = getNodes(
      firstPhosphate,
      secondPhosphate,
      chem,
      addUnsplitNucleotide(6),
    );

    expect(nodes[0]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[0].monomer).toBe(firstPhosphate);
    expect(nodes[1]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[1].monomer).toBe(secondPhosphate);
    expect(nodes[2]).toBeInstanceOf(LinkerSequenceNode);
    expect(nodes[2].monomers).toEqual([chem]);
    expect(nodes).toHaveLength(4);
  });

  it('does not absorb trailing terminal phosphates into a chem linker', () => {
    const chem = addChem(2);
    const firstPhosphate = addPhosphate(4);
    const secondPhosphate = addPhosphate(6);
    const nodes = getNodes(
      addUnsplitNucleotide(0),
      chem,
      firstPhosphate,
      secondPhosphate,
    );

    expect(nodes[1]).toBeInstanceOf(LinkerSequenceNode);
    expect(nodes[1].monomers).toEqual([chem]);
    expect(nodes[2]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[2].monomer).toBe(firstPhosphate);
    expect(nodes[3]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[3].monomer).toBe(secondPhosphate);
    expect(nodes).toHaveLength(4);
  });

  it('keeps a nucleotide phosphate out of the nucleotide when it starts a terminal phosphate run', () => {
    const sugar = addNucleoside(0);
    const firstPhosphate = addPhosphate(2);
    const secondPhosphate = addPhosphate(4);
    const nodes = getNodes(sugar, firstPhosphate, secondPhosphate);

    expect(nodes[0]).toBeInstanceOf(Nucleoside);
    expect(nodes[1]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[1].monomer).toBe(firstPhosphate);
    expect(nodes[2]).toBeInstanceOf(MonomerSequenceNode);
    expect(nodes[2].monomer).toBe(secondPhosphate);
    expect(nodes).toHaveLength(3);
  });

  it('keeps a nucleotide phosphate inside the nucleotide when followed by a non-phosphate', () => {
    const sugar = addNucleoside(0);
    const phosphate = addPhosphate(2);
    const nodes = getNodes(sugar, phosphate, addChem(4));

    expect(nodes[0]).toBeInstanceOf(Nucleotide);
    expect(nodes[0].monomers).toContain(phosphate);
    expect(nodes).toHaveLength(2);
  });

  it('displays a terminal phosphate as p even when its monomer class is CHEM', () => {
    const chemPhosphate = createChemPhosphate(0);
    const nucleotide = addUnsplitNucleotide(2);
    const chain = getChain(chemPhosphate, nucleotide);
    const terminalNode = chain.nodes[0];

    expect(chemPhosphate).toBeInstanceOf(Chem);
    expect(chemPhosphate.isPhosphate).toBe(true);
    expect(terminalNode).toBeInstanceOf(MonomerSequenceNode);
    expect(
      SequenceNodeRendererFactory.fromNode(
        terminalNode,
        new Vec2(0, 0),
        0,
        true,
        chain,
        0,
        -1,
        { chain, senseNodeIndex: 0 },
      ).symbolToDisplay,
    ).toBe('p');
  });

  it('displays a trailing CHEM-class phosphate as p', () => {
    const nucleotide = addUnsplitNucleotide(0);
    const chemPhosphate = createChemPhosphate(2);
    const chain = getChain(nucleotide, chemPhosphate);
    const terminalNode = chain.nodes[1];

    expect(terminalNode).toBeInstanceOf(MonomerSequenceNode);
    expect(
      SequenceNodeRendererFactory.fromNode(
        terminalNode,
        new Vec2(0, 0),
        0,
        true,
        chain,
        1,
        -1,
        { chain, senseNodeIndex: 1 },
      ).symbolToDisplay,
    ).toBe('p');
  });

  it('keeps a CHEM-class phosphate in the middle of a chain as @', () => {
    const firstNucleotide = addUnsplitNucleotide(0);
    const chemPhosphate = createChemPhosphate(2);
    const secondNucleotide = addUnsplitNucleotide(4);
    const chain = getChain(firstNucleotide, chemPhosphate, secondNucleotide);
    const linkerNode = chain.nodes[1];

    expect(linkerNode).toBeInstanceOf(LinkerSequenceNode);
    expect(
      SequenceNodeRendererFactory.fromNode(
        linkerNode,
        new Vec2(0, 0),
        0,
        false,
        chain,
        1,
        -1,
        { chain, senseNodeIndex: 1 },
      ).symbolToDisplay,
    ).toBe('@');
  });

  it('displays an ambiguous terminal phosphate as p', () => {
    const ambiguousPhosphate = createAmbiguousPhosphate(0);
    const nucleotide = addUnsplitNucleotide(2);
    const chain = getChain(ambiguousPhosphate, nucleotide);
    const terminalNode = chain.nodes[0];

    expect(terminalNode).toBeInstanceOf(MonomerSequenceNode);
    expect(
      SequenceNodeRendererFactory.fromNode(
        terminalNode,
        new Vec2(0, 0),
        0,
        true,
        chain,
        0,
        -1,
        { chain, senseNodeIndex: 0 },
      ).symbolToDisplay,
    ).toBe('p');
  });
});
