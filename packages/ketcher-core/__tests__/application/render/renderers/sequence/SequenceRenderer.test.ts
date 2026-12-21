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

  describe('new sequence "plus" button (#5199)', () => {
    const getChainElement = () =>
      canvas.querySelector<SVGGElement>('[data-testid="sequence-chain"]');
    const getPlusButtonRoot = () =>
      canvas.querySelector('[data-testid="NewSequencePlusButton"]')
        ?.parentElement;

    it('groups the sequence items, the hover area and the button of a chain', () => {
      setupCyclicTwoPeptideStructure();

      const chainElement = getChainElement();
      const hoverArea = canvas.querySelector(
        '[data-testid="NewSequenceHoverArea"]',
      );

      expect(chainElement).not.toBeNull();
      // Two peptides and the trailing empty node
      expect(
        chainElement?.querySelectorAll('[data-testid="sequence-item"]'),
      ).toHaveLength(3);
      // The hover area is behind the sequence items to not intercept their events
      expect(chainElement?.firstElementChild).toBe(hoverArea);
      expect(getPlusButtonRoot()?.parentElement).toBe(chainElement);
    });

    it('shows the button while the sequence is hovered', () => {
      setupCyclicTwoPeptideStructure();

      const chainElement = getChainElement();

      expect(getPlusButtonRoot()?.getAttribute('opacity')).toBe('0');

      chainElement?.dispatchEvent(new MouseEvent('mouseenter'));
      expect(getPlusButtonRoot()?.getAttribute('opacity')).toBe('1');

      chainElement?.dispatchEvent(new MouseEvent('mouseleave'));
      expect(getPlusButtonRoot()?.getAttribute('opacity')).toBe('0');
    });

    it('removes chain elements when the sequence is cleared', () => {
      setupCyclicTwoPeptideStructure();

      SequenceRenderer.clear();

      expect(getChainElement()).toBeNull();
      expect(getPlusButtonRoot()).toBeUndefined();
    });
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
