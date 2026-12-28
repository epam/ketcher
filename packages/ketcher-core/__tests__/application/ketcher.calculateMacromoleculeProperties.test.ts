import { vi } from 'vitest';
import {
  CoreEditor,
  EditorHistory,
  resetEditorInstance,
  setEditorInstance,
  type Editor as MicromoleculeEditor,
} from 'application/editor';
import { Ketcher } from 'application/ketcher';
import { ketcherProvider } from 'application/ketcherProvider';
import { FormatterFactory } from 'application/formatters';
import { Nucleotide } from 'domain/entities/Nucleotide';
import { Vec2 } from 'domain/entities';
import { getPeptideLibraryItem } from 'domain/helpers/rna';
import type { StructService } from 'domain/services';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../helpers/dom';
import { coreEditorTheme, polymerEditorTheme } from '../mock-data';

globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

SVGElement.prototype.getBBox = vi
  .fn()
  .mockReturnValue({ x: 0, y: 0, width: 12, height: 12 });

describe('Ketcher.calculateMacromoleculeProperties (#12250)', () => {
  let canvas: SVGSVGElement;
  let coreEditor: CoreEditor;
  let ketcher: Ketcher;
  let calculateMacromoleculeProperties: ReturnType<typeof vi.fn>;
  const originalFlag = globalThis.isPolymerEditorTurnedOn;

  beforeEach(async () => {
    globalThis.isPolymerEditorTurnedOn = true;
    canvas = createPolymerEditorCanvas();
    coreEditor = new CoreEditor({
      canvas,
      theme: coreEditorTheme,
      renderersContainer: createRenderersManager(polymerEditorTheme),
    });
    setEditorInstance(coreEditor);
    await coreEditor.ensureDefaultMonomersLibraryLoaded();

    calculateMacromoleculeProperties = vi.fn().mockResolvedValue({
      properties: JSON.stringify([
        {
          grossFormula: 'C10H15N5O10P2',
          mass: 331.2,
          monomerCount: { nucleotides: { A: 1 } },
          pKa: 2.1,
          extinctionCoefficient: 15400,
          hydrophobicity: [0.1, -0.2],
          Tm: 55.5,
        },
      ]),
    });
    const structService = {
      calculateMacromoleculeProperties,
    } as unknown as StructService;
    const formatterFactory = new FormatterFactory(structService);

    ketcher = new Ketcher(structService, formatterFactory);
    ketcher.addEditor({ serverSettings: {} } as unknown as MicromoleculeEditor);
    ketcherProvider.addKetcherInstance(ketcher);
  });

  afterEach(() => {
    ketcherProvider.removeKetcherInstance(ketcher.id);
    EditorHistory.getInstance(coreEditor).destroy();
    resetEditorInstance();
    canvas.remove();
    globalThis.isPolymerEditorTurnedOn = originalFlag;
  });

  const createLiveNucleotide = () => {
    const created = Nucleotide.createOnCanvas(coreEditor, 'A', new Vec2(0, 0));
    if (!created) {
      throw new Error('Fixture setup failed: live nucleotide not created');
    }
  };

  const createLivePeptide = () => {
    const alanine = getPeptideLibraryItem(coreEditor, 'A');
    if (!alanine) {
      throw new Error('Fixture setup failed: Alanine library item not found');
    }
    coreEditor.drawingEntitiesManager.addMonomer(alanine, new Vec2(0, 0));
  };

  it('rejects in molecules mode', async () => {
    globalThis.isPolymerEditorTurnedOn = false;

    await expect(ketcher.calculateMacromoleculeProperties()).rejects.toThrow(
      'Macromolecule property calculation is available only in macromolecules mode',
    );
  });

  it('rejects when the canvas has nothing eligible for calculation', async () => {
    await expect(ketcher.calculateMacromoleculeProperties()).rejects.toThrow(
      'Macromolecule properties cannot be calculated for the current structure.',
    );
    expect(calculateMacromoleculeProperties).not.toHaveBeenCalled();
  });

  it('maps the raw backend result onto the documented shape for a nucleic-acid structure', async () => {
    createLiveNucleotide();

    const [chainProperties] = await ketcher.calculateMacromoleculeProperties();

    expect(chainProperties.molecularWeight).toEqual({ value: 331.2 });
    expect(chainProperties.formula).toEqual({ value: 'C10H15N5O10P2' });
    expect(chainProperties.isoelectricPoint).toEqual({ value: 2.1 });
    expect(chainProperties.extinctionCoefficient).toEqual({ value: 15400 });
    expect(chainProperties.monomerComposition).toEqual({
      value: {
        nucleotides: [{ naturalAnalogue: 'A', frequency: 1 }],
        peptides: [],
      },
    });
    expect(chainProperties.hydrophobicity).toEqual({
      value: [
        { monomerNumber: 1, hydrophobicity: 0.1 },
        { monomerNumber: 2, hydrophobicity: -0.2 },
      ],
    });
    expect(chainProperties.meltingTemperature).toEqual({ value: 55.5 });
  });

  it('maps the raw backend result onto the documented shape for a peptide structure', async () => {
    calculateMacromoleculeProperties.mockResolvedValue({
      properties: JSON.stringify([
        {
          grossFormula: 'C3H7NO2',
          mass: 89.09,
          monomerCount: { peptides: { Ala: 1 } },
          pKa: 6.11,
          hydrophobicity: [1.8],
        },
      ]),
    });
    createLivePeptide();

    const [chainProperties] = await ketcher.calculateMacromoleculeProperties();

    expect(chainProperties.molecularWeight).toEqual({ value: 89.09 });
    expect(chainProperties.formula).toEqual({ value: 'C3H7NO2' });
    expect(chainProperties.isoelectricPoint).toEqual({ value: 6.11 });
    expect(chainProperties.monomerComposition).toEqual({
      value: {
        nucleotides: [],
        peptides: [{ naturalAnalogue: 'Ala', frequency: 1 }],
      },
    });
    expect(chainProperties.hydrophobicity).toEqual({
      value: [{ monomerNumber: 1, hydrophobicity: 1.8 }],
    });
    expect(chainProperties.extinctionCoefficient).toEqual({
      error: 'Extinction coefficient cannot be calculated for this input.',
    });
    expect(chainProperties.meltingTemperature).toEqual({
      error: 'Melting temperature cannot be calculated for this input.',
    });
  });

  it('defaults upc/nac to the Settings panel defaults (140 mM / 200 µM, in mol/L) when omitted', async () => {
    createLiveNucleotide();

    await ketcher.calculateMacromoleculeProperties();

    expect(calculateMacromoleculeProperties).toHaveBeenCalledWith(
      expect.objectContaining({}),
      { upc: 0.14, nac: 0.0002 },
    );
  });

  it('forwards caller-provided upc/nac overrides', async () => {
    createLiveNucleotide();

    await ketcher.calculateMacromoleculeProperties({ upc: 0.5, nac: 0.001 });

    expect(calculateMacromoleculeProperties).toHaveBeenCalledWith(
      expect.objectContaining({}),
      { upc: 0.5, nac: 0.001 },
    );
  });

  it('reports a property-specific error when the backend omits one property, leaving the others successful', async () => {
    calculateMacromoleculeProperties.mockResolvedValue({
      properties: JSON.stringify([
        {
          grossFormula: 'C10H15N5O10P2',
          mass: 331.2,
          monomerCount: { nucleotides: { A: 1 } },
          // pKa intentionally omitted: not eligible for isoelectric point.
          extinctionCoefficient: 15400,
          hydrophobicity: [0.1],
          Tm: 55.5,
        },
      ]),
    });
    createLiveNucleotide();

    const [chainProperties] = await ketcher.calculateMacromoleculeProperties();

    expect(chainProperties.isoelectricPoint).toEqual({
      error: 'Isoelectric point cannot be calculated for this input.',
    });
    expect(chainProperties.molecularWeight).toEqual({ value: 331.2 });
    expect(chainProperties.meltingTemperature).toEqual({ value: 55.5 });
  });

  it('rejects the whole call when every property is missing for every chain', async () => {
    calculateMacromoleculeProperties.mockResolvedValue({
      properties: JSON.stringify([{ monomerCount: {} }]),
    });
    createLiveNucleotide();

    await expect(ketcher.calculateMacromoleculeProperties()).rejects.toThrow(
      'Macromolecule properties cannot be calculated for the current structure.',
    );
  });

  it("pairs each chain's own hydrophobicity array to that chain's own 1-based monomer numbers, for a multi-chain structure", async () => {
    // Build a real multi-chain structure: a sense strand plus its antisense
    // partner, connected via hydrogen bonds (same construction as
    // Ketcher.getDuplex). Two independent, unconnected chains would fail the
    // eligibility gate below (it requires everything on the canvas to form
    // one connected network), so a duplex is the only realistic way to reach
    // a multi-chain SingleChainMacromoleculeProperties[] result.
    const senseNucleotide = Nucleotide.createOnCanvas(
      coreEditor,
      'A',
      new Vec2(0, 0),
    );
    if (!senseNucleotide) {
      throw new Error('Fixture setup failed: sense nucleotide not created');
    }
    coreEditor.drawingEntitiesManager.createAntisenseChainForMonomers(
      coreEditor.drawingEntitiesManager.monomersArray,
      false,
      { isLiveCanvas: true },
    );

    // The backend reports properties per chain (SingleChainMacromoleculeProperties[]),
    // so the sense and antisense strands produce two separate result entries,
    // each with its own hydrophobicity array restarting at monomer 1.
    calculateMacromoleculeProperties.mockResolvedValue({
      properties: JSON.stringify([
        {
          monomerCount: { nucleotides: { A: 1 } },
          hydrophobicity: [0.1, 0.2, 0.3],
        },
        {
          monomerCount: { nucleotides: { U: 1 } },
          hydrophobicity: [-0.5, -0.6],
        },
      ]),
    });

    const [firstChain, secondChain] =
      await ketcher.calculateMacromoleculeProperties();

    expect(firstChain.hydrophobicity).toEqual({
      value: [
        { monomerNumber: 1, hydrophobicity: 0.1 },
        { monomerNumber: 2, hydrophobicity: 0.2 },
        { monomerNumber: 3, hydrophobicity: 0.3 },
      ],
    });
    expect(secondChain.hydrophobicity).toEqual({
      value: [
        { monomerNumber: 1, hydrophobicity: -0.5 },
        { monomerNumber: 2, hydrophobicity: -0.6 },
      ],
    });
  });
});
