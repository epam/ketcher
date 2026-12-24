import { vi } from 'vitest';
import { CoreEditor, EditorHistory, SequenceMode } from 'application/editor';
import { SequenceRenderer } from 'application/render/renderers/sequence/SequenceRenderer';
import { ChemSequenceItemRenderer } from 'application/render/renderers/sequence/ChemSequenceItemRenderer';
import { BaseSequenceItemRenderer } from 'application/render/renderers/sequence/BaseSequenceItemRenderer';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import { KetSerializer } from 'domain/serializers';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';

// The KET file attached to epam/ketcher#4504: two pairs of linear CHEMs,
// EG/SMPEG2 connected R1-R1 and SMCC/sDBL connected R2-R2.
import chemPairsKet from './fixtures/4504-chem-pairs.ket';

globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));
SVGElement.prototype.getBBox = vi
  .fn()
  .mockReturnValue({ x: 0, y: 0, width: 12, height: 12 });

describe('Sequence mode: CHEMs connected through same-name attachment points (#4504)', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;

  beforeEach(async () => {
    canvas = createPolymerEditorCanvas();
    for (const dimension of ['width', 'height']) {
      Object.defineProperty(canvas, dimension, {
        configurable: true,
        value: { baseVal: { value: 500 } },
      });
    }
    editor = new CoreEditor({
      canvas,
      theme: {},
      renderersContainer: createRenderersManager({}),
      mode: new SequenceMode(),
    });
    await editor.ensureDefaultMonomersLibraryLoaded();
  });

  afterEach(() => {
    EditorHistory.getInstance(editor).destroy();
    canvas.remove();
  });

  // d3 binds each sequence item element to the renderer that drew it.
  const rendererOf = (element: Element): unknown =>
    '__data__' in element ? element.__data__ : undefined;

  const sequenceItems = () =>
    canvas.querySelectorAll('[data-testid="sequence-item"]');

  it('renders each CHEM once and leaves no sequence items after clearing', () => {
    const loaded = new KetSerializer().deserializeToDrawingEntities(
      chemPairsKet,
    );
    if (!loaded) throw new Error('Invalid issue fixture');
    editor.drawingEntitiesManager = loaded.drawingEntitiesManager;

    const chainsCollection = ChainsCollection.fromMonomers([
      ...editor.drawingEntitiesManager.monomers.values(),
    ]);
    chainsCollection.rearrange();
    SequenceRenderer.show(chainsCollection);

    // Each chain also renders a trailing empty item, so count CHEM items by
    // the monomer they draw: every CHEM must be drawn exactly once.
    const renderers = [...sequenceItems()].map(rendererOf);
    // Every sequence item must carry its renderer; fail clearly if d3 stops binding it.
    expect(
      renderers.every(
        (renderer) => renderer instanceof BaseSequenceItemRenderer,
      ),
    ).toBe(true);

    const renderedChems = renderers
      .filter((renderer) => renderer instanceof ChemSequenceItemRenderer)
      .map((renderer) => renderer.node.monomer);
    const monomers = [...editor.drawingEntitiesManager.monomers.values()];

    expect(monomers).toHaveLength(4);
    expect(renderedChems).toHaveLength(monomers.length);
    expect(new Set(renderedChems)).toEqual(new Set(monomers));

    SequenceRenderer.clear();

    expect(sequenceItems()).toHaveLength(0);
  });
});
