import { vi } from 'vitest';
import { CoreEditor, SequenceMode } from 'application/editor';
import { MACROMOLECULES_BOND_TYPES } from 'domain/constants/bonds';
import { ClearTool } from 'application/editor/tools/Clear';
import { SequenceRenderer } from 'application/render/renderers/sequence/SequenceRenderer';
import { BaseSequenceItemRenderer } from 'application/render/renderers/sequence/BaseSequenceItemRenderer';
import { notifyRenderComplete } from 'application/render/notifyRenderComplete';
import { getSvgFromDrawnStructures } from '../../../../../src/utilities/getSvgFromDrawnStructures';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import { Vec2 } from 'domain/entities';
import { Nucleotide } from 'domain/entities/Nucleotide';
import { AttachmentPointName } from 'domain/types';
import {
  coreEditorTheme,
  peptideMonomerItem,
  polymerEditorTheme,
} from '../../../../mock-data';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../../helpers/dom';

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

describe('SequenceRenderer', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;

  const getSequenceBondPaths = () =>
    Array.from(
      canvas.querySelectorAll<SVGPathElement>(
        '.drawn-structures > g > path[stroke="black"][fill="none"]',
      ),
    );

  const showCurrentMonomersInSequenceLayout = () => {
    editor.drawingEntitiesManager.clearCanvas();
    const chainsCollection = ChainsCollection.fromMonomers([
      ...editor.drawingEntitiesManager.monomers.values(),
    ]);

    chainsCollection.rearrange();
    SequenceRenderer.show(chainsCollection);
  };

  // Adds two peptide monomers connected by two R2->R1 polymer bonds (forming a
  // cycle) and renders them in sequence layout. This reproduces the minimal
  // structural shape from the original bug report (a cyclic chain that draws
  // a single sequence-level bond path above the row).
  const setupCyclicTwoPeptideStructure = () => {
    const addFirstMonomerCommand = editor.drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      new Vec2(0, 0),
    );
    const addSecondMonomerCommand = editor.drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      new Vec2(10, 0),
    );
    editor.renderersContainer.update(addFirstMonomerCommand);
    editor.renderersContainer.update(addSecondMonomerCommand);

    const [firstMonomer, secondMonomer] = [
      ...editor.drawingEntitiesManager.monomers.values(),
    ];

    editor.renderersContainer.update(
      editor.drawingEntitiesManager.createPolymerBond(
        firstMonomer,
        secondMonomer,
        AttachmentPointName.R2,
        AttachmentPointName.R1,
        MACROMOLECULES_BOND_TYPES.SINGLE,
      ),
    );
    editor.renderersContainer.update(
      editor.drawingEntitiesManager.createPolymerBond(
        // The argument order is intentionally swapped relative to the call
        // above: this second bond closes the cycle (second -> first).
        secondMonomer, // NOSONAR
        firstMonomer,
        AttachmentPointName.R2,
        AttachmentPointName.R1,
        MACROMOLECULES_BOND_TYPES.SINGLE,
      ),
    );

    showCurrentMonomersInSequenceLayout();
  };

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
    SequenceRenderer.clear();
    document.body.innerHTML = '';
    notifyRenderComplete.cancel();
    vi.clearAllMocks();
  });

  it('does not duplicate sequence bond paths when re-rendering via startNewSequence', () => {
    setupCyclicTwoPeptideStructure();

    expect(getSequenceBondPaths()).toHaveLength(1);

    SequenceRenderer.startNewSequence(0);

    expect(getSequenceBondPaths()).toHaveLength(1);
  });

  describe('counter visibility next to the sync edit caret (#8960)', () => {
    beforeEach(async () => {
      await editor.ensureDefaultMonomersLibraryLoaded();
    });

    afterEach(() => {
      // Remove the own-property overrides so the SVG prototype getters apply again
      for (const dimension of ['width', 'height']) {
        Reflect.deleteProperty(canvas, dimension);
      }
    });

    const getCounterText = (renderer: unknown) =>
      renderer instanceof BaseSequenceItemRenderer
        ? renderer.counterElement?.text()
        : undefined;

    const setupDuplex = (length: number, withAntisense = true) => {
      for (const dimension of ['width', 'height']) {
        Object.defineProperty(canvas, dimension, {
          configurable: true,
          value: { baseVal: { value: 500 } },
        });
      }
      const nucleotides = Array.from({ length }, (_, index) => {
        const created = Nucleotide.createOnCanvas(
          editor,
          'A',
          new Vec2(index * 1.6, 0),
        );
        if (!created) throw new Error('Failed to create nucleotide');
        return created.node;
      });
      nucleotides.slice(1).forEach((node, index) => {
        editor.drawingEntitiesManager.createPolymerBond(
          nucleotides[index].phosphate,
          node.sugar,
          AttachmentPointName.R2,
          AttachmentPointName.R1,
        );
      });
      editor.drawingEntitiesManager.selectDrawingEntities([
        ...editor.drawingEntitiesManager.monomers.values(),
      ]);
      if (withAntisense) {
        editor.drawingEntitiesManager.createAntisenseChain(false);
      }
      editor.drawingEntitiesManager.unselectAllDrawingEntities();
      const mode = editor.mode as SequenceMode;
      mode.turnOnEditMode();
      if (withAntisense) {
        mode.turnOnSyncEditMode();
      }

      // Renderers are recreated on re-render, so always read them lazily.
      const senseCounter = (nodeIndex: number) =>
        getCounterText(nucleotides[nodeIndex].rnaBase.renderer);

      // Antisense nodes are looked up by column (overall node index)
      const antisenseCounter = (columnIndex: number) => {
        let text: string | undefined;
        SequenceRenderer.forEachNode(
          ({ twoStrandedNode, nodeIndexOverall }) => {
            if (nodeIndexOverall === columnIndex) {
              text = getCounterText(twoStrandedNode.antisenseNode?.renderer);
            }
          },
        );
        return text;
      };

      return { mode, senseCounter, antisenseCounter };
    };

    it('hides the counter of the last symbol when the caret is next to it', () => {
      const { senseCounter } = setupDuplex(10);

      SequenceRenderer.setCaretPosition(10);
      expect(senseCounter(9)).toBeUndefined();

      SequenceRenderer.setCaretPosition(9);
      expect(senseCounter(9)).toBeUndefined();

      SequenceRenderer.setCaretPosition(0);
      expect(senseCounter(9)).toBe('10');
    });

    it('shows the counter again when sync edit mode is turned off', () => {
      const { mode, senseCounter } = setupDuplex(10);

      SequenceRenderer.setCaretPosition(10);
      expect(senseCounter(9)).toBeUndefined();

      mode.turnOffSyncEditMode();
      expect(senseCounter(9)).toBe('10');
    });

    it('always shows the counter when the number is not greater than 9', () => {
      const { senseCounter } = setupDuplex(9);

      for (const position of [0, 8, 9]) {
        SequenceRenderer.setCaretPosition(position);
        expect(senseCounter(8)).toBe('9');
      }
    });

    it('hides the counter of the 20th symbol in a longer chain', () => {
      const { senseCounter } = setupDuplex(25);

      SequenceRenderer.setCaretPosition(20);
      expect(senseCounter(19)).toBeUndefined();

      SequenceRenderer.setCaretPosition(19);
      expect(senseCounter(19)).toBeUndefined();

      SequenceRenderer.setCaretPosition(0);
      expect(senseCounter(19)).toBe('20');
    });

    it('does not hide the counter when the caret is farther than one symbol away', () => {
      const { senseCounter } = setupDuplex(25);

      SequenceRenderer.setCaretPosition(11);
      expect(senseCounter(9)).toBe('10');
    });

    it('hides the antisense counter in the caret column and restores it after the caret moves away', () => {
      const { antisenseCounter } = setupDuplex(10);

      // The antisense counter of the first column is the last number (10)
      SequenceRenderer.setCaretPosition(5);
      expect(antisenseCounter(0)).toBe('10');

      SequenceRenderer.setCaretPosition(0);
      expect(antisenseCounter(0)).toBeUndefined();

      SequenceRenderer.setCaretPosition(1);
      expect(antisenseCounter(0)).toBeUndefined();

      SequenceRenderer.setCaretPosition(5);
      expect(antisenseCounter(0)).toBe('10');
    });

    it('keeps the counter visible in plain edit mode of a single chain', () => {
      const { senseCounter } = setupDuplex(10, false);

      for (const position of [9, 10]) {
        SequenceRenderer.setCaretPosition(position);
        expect(senseCounter(9)).toBe('10');
      }
    });
  });

  it('removes sequence bond paths created across multiple renders when ClearTool runs', () => {
    setupCyclicTwoPeptideStructure();
    SequenceRenderer.startNewSequence(0);

    expect(getSequenceBondPaths()).toHaveLength(1);

    // ClearTool performs all of its work in the constructor as a side effect.
    // Instantiating it is how the tool is "run",
    // so the constructed instance is intentionally discarded.

    // @ts-expect-error TS6133.
    const _ = new ClearTool(editor);

    expect(editor.drawingEntitiesManager.hasDrawingEntities).toBe(false);
    expect(getSequenceBondPaths()).toHaveLength(0);
  });

  it('keeps the caret and the chain start arrow out of the exported SVG (#4669)', () => {
    setupCyclicTwoPeptideStructure();
    // In text-editing mode the first symbol of a chain carries the start arrow
    (editor.mode as SequenceMode).isEditMode = true;
    showCurrentMonomersInSequenceLayout();
    const [monomer] = [...editor.drawingEntitiesManager.monomers.values()];
    (monomer.renderer as BaseSequenceItemRenderer).showCaret();

    const caret = canvas.querySelector('.blinking');
    const arrow = canvas.querySelector('[data-testid="sequence-start-arrow"]');
    expect(caret).not.toBeNull();
    expect(arrow).not.toBeNull();

    const svg = getSvgFromDrawnStructures(canvas, 'file');

    expect(svg).not.toContain('blinking');
    expect(svg).not.toContain('sequence-start-arrow');
  });

  it('returns the next chain position when no chains are rendered (#12975)', () => {
    SequenceRenderer.show(ChainsCollection.fromMonomers([]));

    expect(SequenceRenderer.chainsCollection.chains).toHaveLength(0);

    let nextChainPosition: Vec2 | undefined;
    expect(() => {
      nextChainPosition = SequenceRenderer.getNextChainPosition();
    }).not.toThrow();
    expect(nextChainPosition).toEqual(SequenceRenderer.lastChainStartPosition);
  });
});
