import { vi } from 'vitest';
import { CoreEditor, SequenceMode } from 'application/editor';
import { MACROMOLECULES_BOND_TYPES } from 'domain/constants/bonds';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import type { Chain } from 'domain/entities/monomer-chains/Chain';
import { Vec2, type BaseMonomer } from 'domain/entities';
import { AttachmentPointName } from 'domain/types';
import {
  getNextMonomerInChain,
  getPreviousMonomerInChain,
} from 'domain/helpers/monomers';
import {
  chemMonomerItem,
  coreEditorTheme,
  peptideMonomerItem,
  polymerEditorTheme,
} from '../../../mock-data';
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

// Every monomer must belong to exactly one chain: a duplicate leaves an
// orphaned sequence renderer behind, a missing one is not rendered at all.
// Neighbor lookups must also agree from both sides of every link.
const expectEachMonomerInOneConsistentChain = (
  chainsCollection: ChainsCollection,
  monomers: BaseMonomer[],
) => {
  const monomersInChains = chainsCollection.chains.flatMap((chain) =>
    chain.nodes.flatMap((node) => node.monomers),
  );
  const occurrences = new Map<BaseMonomer, number>();
  for (const monomer of monomersInChains) {
    occurrences.set(monomer, (occurrences.get(monomer) ?? 0) + 1);
  }

  for (const monomer of monomers) {
    expect(occurrences.get(monomer)).toBe(1);

    const next = getNextMonomerInChain(monomer);
    if (next) {
      expect(getPreviousMonomerInChain(next)).toBe(monomer);
    }

    const previous = getPreviousMonomerInChain(monomer);
    if (previous) {
      expect(getNextMonomerInChain(previous)).toBe(monomer);
    }
  }
};

describe('CHEM chain layout (Sequence and Snake modes)', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;

  beforeEach(() => {
    canvas = createPolymerEditorCanvas();
    editor = new CoreEditor({
      theme: coreEditorTheme,
      canvas,
      renderersContainer: createRenderersManager(polymerEditorTheme),
      mode: new SequenceMode(),
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  const addPeptide = (position: Vec2): BaseMonomer => {
    const command = editor.drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      position,
    );
    editor.renderersContainer.update(command);
    return command.operations[0].monomer as BaseMonomer;
  };

  const addChem = (position: Vec2): BaseMonomer => {
    const command = editor.drawingEntitiesManager.addMonomer(
      chemMonomerItem,
      position,
    );
    editor.renderersContainer.update(command);
    return command.operations[0].monomer as BaseMonomer;
  };

  const connect = (
    firstMonomer: BaseMonomer,
    firstAttachmentPoint: AttachmentPointName,
    secondMonomer: BaseMonomer,
    secondAttachmentPoint: AttachmentPointName,
  ): void => {
    editor.renderersContainer.update(
      editor.drawingEntitiesManager.createPolymerBond(
        firstMonomer,
        secondMonomer,
        firstAttachmentPoint,
        secondAttachmentPoint,
        MACROMOLECULES_BOND_TYPES.SINGLE,
      ),
    );
  };

  const buildChains = (): ChainsCollection => {
    const chainsCollection = ChainsCollection.fromMonomers([
      ...editor.drawingEntitiesManager.monomers.values(),
    ]);
    chainsCollection.rearrange();
    return chainsCollection;
  };

  const chainOf = (
    chainsCollection: ChainsCollection,
    monomer: BaseMonomer,
  ): Chain | undefined => chainsCollection.monomerToChain.get(monomer);

  describe('terminal CHEM (one used attachment point) stays in line', () => {
    it('remains in line when connected through R2-R1', () => {
      const peptide1 = addPeptide(new Vec2(0, 0));
      const peptide2 = addPeptide(new Vec2(10, 0));
      const chem = addChem(new Vec2(20, 0));

      connect(
        peptide1,
        AttachmentPointName.R2,
        peptide2,
        AttachmentPointName.R1,
      );
      connect(peptide2, AttachmentPointName.R2, chem, AttachmentPointName.R1);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(1);
      expect(chainOf(chainsCollection, chem)).toBe(
        chainOf(chainsCollection, peptide2),
      );
    });

    it('remains in line when connected through R1-R1 (CHEM at the beginning)', () => {
      const chem = addChem(new Vec2(0, 0));
      const peptide1 = addPeptide(new Vec2(10, 0));
      const peptide2 = addPeptide(new Vec2(20, 0));

      connect(chem, AttachmentPointName.R1, peptide1, AttachmentPointName.R1);
      connect(
        peptide1,
        AttachmentPointName.R2,
        peptide2,
        AttachmentPointName.R1,
      );

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(1);
      expect(chainOf(chainsCollection, chem)).toBe(
        chainOf(chainsCollection, peptide1),
      );
    });

    it('remains in line when connected through R2-R3 (CHEM at the end)', () => {
      const peptide1 = addPeptide(new Vec2(0, 0));
      const peptide2 = addPeptide(new Vec2(10, 0));
      const chem = addChem(new Vec2(20, 0));

      connect(
        peptide1,
        AttachmentPointName.R2,
        peptide2,
        AttachmentPointName.R1,
      );
      connect(peptide2, AttachmentPointName.R2, chem, AttachmentPointName.R3);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(1);
      expect(chainOf(chainsCollection, chem)).toBe(
        chainOf(chainsCollection, peptide2),
      );
    });

    it('remains in line when connected through R1-R3 (CHEM at the beginning)', () => {
      const chem = addChem(new Vec2(0, 0));
      const peptide1 = addPeptide(new Vec2(10, 0));
      const peptide2 = addPeptide(new Vec2(20, 0));

      connect(chem, AttachmentPointName.R3, peptide1, AttachmentPointName.R1);
      connect(
        peptide1,
        AttachmentPointName.R2,
        peptide2,
        AttachmentPointName.R1,
      );

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(1);
      expect(chainOf(chainsCollection, chem)).toBe(
        chainOf(chainsCollection, peptide1),
      );
    });

    it('remains in line as a 5\u2032 cap connected through its own R2 to the neighbor R1', () => {
      const chem = addChem(new Vec2(0, 0));
      const peptide1 = addPeptide(new Vec2(10, 0));
      const peptide2 = addPeptide(new Vec2(20, 0));

      connect(chem, AttachmentPointName.R2, peptide1, AttachmentPointName.R1);
      connect(
        peptide1,
        AttachmentPointName.R2,
        peptide2,
        AttachmentPointName.R1,
      );

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(1);
      expect(chainOf(chainsCollection, chem)).toBe(
        chainOf(chainsCollection, peptide1),
      );
    });
  });

  describe('internal CHEM (two used attachment points) stays in line with the preceding chain', () => {
    it('remains in line with standard R2-R1 connections', () => {
      const peptide1 = addPeptide(new Vec2(0, 0));
      const chem = addChem(new Vec2(10, 0));
      const peptide2 = addPeptide(new Vec2(20, 0));

      connect(peptide1, AttachmentPointName.R2, chem, AttachmentPointName.R1);
      connect(chem, AttachmentPointName.R2, peptide2, AttachmentPointName.R1);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(1);
      expect(chainOf(chainsCollection, chem)).toBe(
        chainOf(chainsCollection, peptide1),
      );
    });

    it('remains in line with nonstandard R3/R4 connections', () => {
      const peptide1 = addPeptide(new Vec2(0, 0));
      const chem = addChem(new Vec2(10, 0));
      const peptide2 = addPeptide(new Vec2(20, 0));

      connect(peptide1, AttachmentPointName.R2, chem, AttachmentPointName.R3);
      connect(chem, AttachmentPointName.R4, peptide2, AttachmentPointName.R1);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(1);
      expect(chainOf(chainsCollection, chem)).toBe(
        chainOf(chainsCollection, peptide1),
      );
    });

    it('remains in line with nonstandard R1/R3 connections', () => {
      const peptide1 = addPeptide(new Vec2(0, 0));
      const chem = addChem(new Vec2(10, 0));
      const peptide2 = addPeptide(new Vec2(20, 0));

      connect(peptide1, AttachmentPointName.R2, chem, AttachmentPointName.R1);
      connect(chem, AttachmentPointName.R3, peptide2, AttachmentPointName.R1);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(1);
      expect(chainOf(chainsCollection, chem)).toBe(
        chainOf(chainsCollection, peptide1),
      );
    });
  });

  describe('branched CHEM keeps the previous layout behavior', () => {
    it('places a CHEM with more than two used attachment points on the backbone only', () => {
      const peptide1 = addPeptide(new Vec2(0, 0));
      const chem = addChem(new Vec2(10, 0));
      const peptide2 = addPeptide(new Vec2(20, 0));
      const peptide3 = addPeptide(new Vec2(10, 10));

      connect(peptide1, AttachmentPointName.R2, chem, AttachmentPointName.R1);
      connect(chem, AttachmentPointName.R2, peptide2, AttachmentPointName.R1);
      // Third connection makes the CHEM branched (3 used attachment points).
      connect(chem, AttachmentPointName.R3, peptide3, AttachmentPointName.R1);

      const chainsCollection = buildChains();

      // The CHEM stays on the R2-R1 backbone with peptide1/peptide2 ...
      expect(chainOf(chainsCollection, chem)).toBe(
        chainOf(chainsCollection, peptide1),
      );
      expect(chainOf(chainsCollection, peptide2)).toBe(
        chainOf(chainsCollection, chem),
      );
      // ... while the extra (side-chain) connection to peptide3 remains on a
      // separate chain/line, matching the previous behavior for branched CHEMs.
      expect(chainOf(chainsCollection, peptide3)).not.toBe(
        chainOf(chainsCollection, chem),
      );
    });
  });

  describe('non-CHEM monomer layout is unchanged', () => {
    it('keeps two peptides connected through R1-R1 on separate lines', () => {
      const peptide1 = addPeptide(new Vec2(0, 0));
      const peptide2 = addPeptide(new Vec2(10, 0));

      connect(
        peptide1,
        AttachmentPointName.R1,
        peptide2,
        AttachmentPointName.R1,
      );

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(2);
      expect(chainOf(chainsCollection, peptide1)).not.toBe(
        chainOf(chainsCollection, peptide2),
      );
    });
  });

  describe('CHEM side-chain cross-links do not merge separate chains', () => {
    it('keeps two CHEM backbones separate when cross-linked through non-backbone APs (R4-R4)', () => {
      const chem1 = addChem(new Vec2(0, 0));
      const chem2 = addChem(new Vec2(10, 0));
      const chem3 = addChem(new Vec2(0, 10));
      const chem4 = addChem(new Vec2(10, 10));

      connect(chem1, AttachmentPointName.R2, chem2, AttachmentPointName.R1);
      connect(chem3, AttachmentPointName.R2, chem4, AttachmentPointName.R1);
      connect(chem1, AttachmentPointName.R4, chem3, AttachmentPointName.R4);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(2);
      expect(chainOf(chainsCollection, chem1)).toBe(
        chainOf(chainsCollection, chem2),
      );
      expect(chainOf(chainsCollection, chem3)).toBe(
        chainOf(chainsCollection, chem4),
      );
      expect(chainOf(chainsCollection, chem1)).not.toBe(
        chainOf(chainsCollection, chem3),
      );
    });
  });

  describe('linear CHEMs joined through same-name attachment points (#4504)', () => {
    const expectConsistentChains = (chainsCollection: ChainsCollection) =>
      expectEachMonomerInOneConsistentChain(chainsCollection, [
        ...editor.drawingEntitiesManager.monomers.values(),
      ]);

    it('shows each CHEM of an isolated R1-R1 pair once, on separate chains', () => {
      const chem1 = addChem(new Vec2(0, 0));
      const chem2 = addChem(new Vec2(10, 0));

      connect(chem1, AttachmentPointName.R1, chem2, AttachmentPointName.R1);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(2);
      expect(chainOf(chainsCollection, chem1)).not.toBe(
        chainOf(chainsCollection, chem2),
      );
      expectConsistentChains(chainsCollection);
    });

    it('shows each CHEM of an isolated R2-R2 pair once, on separate chains', () => {
      const chem1 = addChem(new Vec2(0, 0));
      const chem2 = addChem(new Vec2(10, 0));

      connect(chem1, AttachmentPointName.R2, chem2, AttachmentPointName.R2);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(2);
      expect(chainOf(chainsCollection, chem1)).not.toBe(
        chainOf(chainsCollection, chem2),
      );
      expectConsistentChains(chainsCollection);
    });

    it('shows an R1-R1 pair and an R2-R2 pair on one canvas as four chains', () => {
      const chem1 = addChem(new Vec2(0, 0));
      const chem2 = addChem(new Vec2(10, 0));
      const chem3 = addChem(new Vec2(0, 10));
      const chem4 = addChem(new Vec2(10, 10));

      connect(chem1, AttachmentPointName.R1, chem2, AttachmentPointName.R1);
      connect(chem3, AttachmentPointName.R2, chem4, AttachmentPointName.R2);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(4);
      expectConsistentChains(chainsCollection);
    });

    it('keeps a chain-head CHEM in its chain when R1-R1 joins an isolated CHEM', () => {
      const headChem = addChem(new Vec2(0, 0));
      const peptide = addPeptide(new Vec2(10, 0));
      const isolatedChem = addChem(new Vec2(0, 10));

      connect(
        headChem,
        AttachmentPointName.R2,
        peptide,
        AttachmentPointName.R1,
      );
      connect(
        headChem,
        AttachmentPointName.R1,
        isolatedChem,
        AttachmentPointName.R1,
      );

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(2);
      expect(chainOf(chainsCollection, headChem)).toBe(
        chainOf(chainsCollection, peptide),
      );
      expect(chainOf(chainsCollection, isolatedChem)).not.toBe(
        chainOf(chainsCollection, headChem),
      );
      expectConsistentChains(chainsCollection);
    });

    it('keeps an isolated CHEM visible when R2-R2 joins it to a chain-tail CHEM', () => {
      const peptide = addPeptide(new Vec2(0, 0));
      const tailChem = addChem(new Vec2(10, 0));
      const isolatedChem = addChem(new Vec2(10, 10));

      connect(
        peptide,
        AttachmentPointName.R2,
        tailChem,
        AttachmentPointName.R1,
      );
      connect(
        tailChem,
        AttachmentPointName.R2,
        isolatedChem,
        AttachmentPointName.R2,
      );

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(2);
      expect(chainOf(chainsCollection, tailChem)).toBe(
        chainOf(chainsCollection, peptide),
      );
      expect(chainOf(chainsCollection, isolatedChem)).not.toBe(
        chainOf(chainsCollection, tailChem),
      );
      expectConsistentChains(chainsCollection);
    });

    it('keeps two chain-head CHEMs joined R1-R1 on separate chains', () => {
      const chem1 = addChem(new Vec2(0, 0));
      const peptide1 = addPeptide(new Vec2(10, 0));
      const chem2 = addChem(new Vec2(0, 10));
      const peptide2 = addPeptide(new Vec2(10, 10));

      connect(chem1, AttachmentPointName.R2, peptide1, AttachmentPointName.R1);
      connect(chem2, AttachmentPointName.R2, peptide2, AttachmentPointName.R1);
      connect(chem1, AttachmentPointName.R1, chem2, AttachmentPointName.R1);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(2);
      expect(chainOf(chainsCollection, chem1)).toBe(
        chainOf(chainsCollection, peptide1),
      );
      expect(chainOf(chainsCollection, chem2)).toBe(
        chainOf(chainsCollection, peptide2),
      );
      expectConsistentChains(chainsCollection);
    });

    it('keeps two chain-tail CHEMs joined R2-R2 on separate chains', () => {
      const peptide1 = addPeptide(new Vec2(0, 0));
      const chem1 = addChem(new Vec2(10, 0));
      const peptide2 = addPeptide(new Vec2(0, 10));
      const chem2 = addChem(new Vec2(10, 10));

      connect(peptide1, AttachmentPointName.R2, chem1, AttachmentPointName.R1);
      connect(peptide2, AttachmentPointName.R2, chem2, AttachmentPointName.R1);
      connect(chem1, AttachmentPointName.R2, chem2, AttachmentPointName.R2);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(2);
      expect(chainOf(chainsCollection, chem1)).toBe(
        chainOf(chainsCollection, peptide1),
      );
      expect(chainOf(chainsCollection, chem2)).toBe(
        chainOf(chainsCollection, peptide2),
      );
      expectConsistentChains(chainsCollection);
    });

    it('splits a run of alternating R2-R2, R2-R1 and R1-R1 CHEM links without duplicates', () => {
      const peptide = addPeptide(new Vec2(0, 0));
      const chemX = addChem(new Vec2(10, 0));
      const chemY = addChem(new Vec2(20, 0));
      const chemZ = addChem(new Vec2(30, 0));
      const chemW = addChem(new Vec2(40, 0));

      connect(peptide, AttachmentPointName.R2, chemX, AttachmentPointName.R1);
      connect(chemX, AttachmentPointName.R2, chemY, AttachmentPointName.R2);
      connect(chemZ, AttachmentPointName.R2, chemY, AttachmentPointName.R1);
      connect(chemZ, AttachmentPointName.R1, chemW, AttachmentPointName.R1);

      const chainsCollection = buildChains();

      expect(chainsCollection.chains).toHaveLength(3);
      expect(chainOf(chainsCollection, chemX)).toBe(
        chainOf(chainsCollection, peptide),
      );
      expect(chainOf(chainsCollection, chemZ)).toBe(
        chainOf(chainsCollection, chemY),
      );
      expect(chainOf(chainsCollection, chemW)).not.toBe(
        chainOf(chainsCollection, chemZ),
      );
      expectConsistentChains(chainsCollection);
    });
  });
});
