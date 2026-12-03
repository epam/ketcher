import { CoreEditor, SequenceMode } from 'application/editor';
import { EditorType } from 'application/editor/editor.types';
import {
  findExactRnaPreset,
  findMacroRnaPresetTargets,
  getLibraryComposition,
  recognizeMacroRnaPreset,
} from 'application/editor/rnaPresetRecognition';
import { KetConnectionType } from 'application/formatters/types/ket';
import { SequenceRenderer } from 'application/render/renderers/sequence/SequenceRenderer';
import { KetMonomerClass } from 'domain/constants/monomers';
import {
  Atom,
  Bond,
  Chain,
  Phosphate,
  PolymerBond,
  RNABase,
  Struct,
  Sugar,
} from 'domain/entities';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { AttachmentPointName, type MonomerItemType } from 'domain/types';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../helpers/dom';
import {
  coreEditorTheme,
  peptideMonomerItem,
  polymerEditorTheme,
} from '../../mock-data';

const createItem = (
  monomerClass: KetMonomerClass,
  label: string,
  points: AttachmentPointName[],
): MonomerItemType => {
  const struct = new Struct();
  const attachmentAtom = struct.atoms.add(new Atom({ label: 'C' }));
  const attachmentPoints = points.map((point, index) => {
    const leavingAtom = struct.atoms.add(new Atom({ label: 'H' }));
    struct.bonds.add(
      new Bond({ begin: attachmentAtom, end: leavingAtom, type: 1 }),
    );
    return {
      label: point,
      type: (['left', 'right', 'side'] as const)[index],
      attachmentAtom,
      leavingGroup: { atoms: [leavingAtom] },
    };
  });
  return {
    ...peptideMonomerItem,
    label,
    struct,
    attachmentPoints,
    props: {
      ...peptideMonomerItem.props,
      id: `${monomerClass}-${label}`,
      MonomerClass: monomerClass,
      MonomerType: 'RNA',
      MonomerName: label,
      Name: label,
      MonomerNaturalAnalogCode: label,
    },
  };
};

const shapes = [
  { name: 'left pair', base: false, side: 'left' },
  { name: 'left triplet', base: true, side: 'left' },
  { name: 'sugar/base', base: true, side: undefined },
  { name: 'right triplet', base: true, side: 'right' },
  { name: 'right pair', base: false, side: 'right' },
] as const;

const connect = (
  manager: DrawingEntitiesManager,
  first: BaseMonomer,
  firstPoint: AttachmentPointName,
  second: BaseMonomer,
  secondPoint: AttachmentPointName,
) => {
  const bond = new PolymerBond(first, second);
  first.setBond(firstPoint, bond);
  second.setBond(secondPoint, bond);
  manager.polymerBonds.set(bond.id, bond);
  return bond;
};

const createGraph = (shape: (typeof shapes)[number]) => {
  const manager = new DrawingEntitiesManager();
  const sugar = new Sugar(
    createItem(KetMonomerClass.Sugar, 'R', [
      AttachmentPointName.R1,
      AttachmentPointName.R2,
      AttachmentPointName.R3,
    ]),
  );
  const base = new RNABase(
    createItem(KetMonomerClass.Base, 'A', [AttachmentPointName.R1]),
  );
  const phosphate = new Phosphate(
    createItem(KetMonomerClass.Phosphate, 'P', [
      AttachmentPointName.R1,
      AttachmentPointName.R2,
    ]),
  );
  const monomers = [
    sugar,
    ...(shape.base ? [base] : []),
    ...(shape.side ? [phosphate] : []),
  ];
  monomers.forEach((monomer) => {
    manager.monomers.set(monomer.id, monomer);
    monomer.turnOnSelection();
  });
  if (shape.base) {
    connect(
      manager,
      sugar,
      AttachmentPointName.R3,
      base,
      AttachmentPointName.R1,
    );
  }
  if (shape.side) {
    connect(
      manager,
      sugar,
      shape.side === 'left' ? AttachmentPointName.R1 : AttachmentPointName.R2,
      phosphate,
      shape.side === 'left' ? AttachmentPointName.R2 : AttachmentPointName.R1,
    );
  }
  return { manager, sugar, base, phosphate };
};

describe('RNA preset graph recognition', () => {
  it.each(shapes)('recognizes $name by named attachment points', (shape) => {
    const { manager, sugar, base, phosphate } = createGraph(shape);
    const selection = [...manager.selectedMonomers];

    const result = recognizeMacroRnaPreset(manager, false);

    expect(result?.target).toEqual({
      editorType: EditorType.Macromolecules,
      monomerIds: {
        sugar: sugar.id,
        ...(shape.base && { base: base.id }),
        ...(shape.side && {
          phosphate: phosphate.id,
          phosphatePosition: shape.side,
        }),
      },
    });
    expect(result?.composition).toEqual({
      sugar: sugar.monomerItem,
      ...(shape.base && { base: base.monomerItem }),
      ...(shape.side && {
        phosphate: phosphate.monomerItem,
        phosphatePosition: shape.side,
      }),
    });
    expect(manager.selectedMonomers).toEqual(selection);
  });

  it.each(shapes)('limits Sequence recognition for $name', (shape) => {
    const { manager } = createGraph(shape);

    expect(Boolean(recognizeMacroRnaPreset(manager, true))).toBe(
      shape.side !== 'left',
    );
  });

  it('recognizes the whole sugar–phosphate linker selected as one Sequence symbol', () => {
    const { manager, sugar, phosphate } = createGraph(shapes[4]);
    phosphate.turnOffSelection();
    const chain = new Chain(sugar);
    const selection = vi.spyOn(SequenceRenderer, 'selections', 'get');
    const canvas = createPolymerEditorCanvas();
    const editor = new CoreEditor({
      canvas,
      theme: coreEditorTheme,
      renderersContainer: createRenderersManager(polymerEditorTheme),
      mode: new SequenceMode(),
    });
    try {
      editor.drawingEntitiesManager = manager;
      selection.mockReturnValue([
        [
          {
            node: { chain, senseNode: chain.nodes[0], senseNodeIndex: 0 },
            nodeIndexOverall: 0,
          },
        ],
      ]);
      expect(
        editor.getSelectedRnaPreset(EditorType.Macromolecules)?.target,
      ).toEqual({
        editorType: EditorType.Macromolecules,
        monomerIds: {
          sugar: sugar.id,
          phosphate: phosphate.id,
          phosphatePosition: 'right',
        },
      });
      expect(manager.selectedMonomers).toEqual([sugar]);
    } finally {
      selection.mockRestore();
      editor.destroy();
      canvas.remove();
    }
  });

  it('rejects a base connected to the wrong sugar attachment point', () => {
    const { manager, sugar, base } = createGraph(shapes[2]);
    sugar.unsetBond(AttachmentPointName.R3);
    base.unsetBond(AttachmentPointName.R1);
    manager.polymerBonds.clear();
    connect(
      manager,
      sugar,
      AttachmentPointName.R2,
      base,
      AttachmentPointName.R1,
    );

    expect(recognizeMacroRnaPreset(manager, false)).toBeUndefined();
  });

  it('rejects an additional covalent connection inside a triplet', () => {
    const { manager, sugar, phosphate } = createGraph(shapes[3]);
    connect(
      manager,
      sugar,
      AttachmentPointName.R1,
      phosphate,
      AttachmentPointName.R2,
    );

    expect(recognizeMacroRnaPreset(manager, false)).toBeUndefined();
  });

  it('rejects a disconnected selected component', () => {
    const { manager } = createGraph(shapes[2]);
    const extra = new Phosphate(
      createItem(KetMonomerClass.Phosphate, 'P', [AttachmentPointName.R1]),
    );
    extra.turnOnSelection();
    manager.monomers.set(extra.id, extra);

    expect(recognizeMacroRnaPreset(manager, false)).toBeUndefined();
  });

  it('derives a legacy library preset side from its explicit AP connections', () => {
    const { sugar, base, phosphate } = createGraph(shapes[3]);
    const endpoint = (monomer: BaseMonomer, point: AttachmentPointName) => ({
      templateId: `monomerTemplate-${monomer.monomerItem.props.id}`,
      attachmentPointId: point,
    });

    expect(
      getLibraryComposition({
        name: 'Legacy',
        sugar: sugar.monomerItem,
        base: base.monomerItem,
        phosphate: phosphate.monomerItem,
        connections: [
          {
            connectionType: KetConnectionType.SINGLE,
            endpoint1: endpoint(sugar, AttachmentPointName.R3),
            endpoint2: endpoint(base, AttachmentPointName.R1),
          },
          {
            connectionType: KetConnectionType.SINGLE,
            endpoint1: endpoint(sugar, AttachmentPointName.R2),
            endpoint2: endpoint(phosphate, AttachmentPointName.R1),
          },
        ],
      }),
    ).toEqual({
      sugar: sugar.monomerItem,
      base: base.monomerItem,
      phosphate: phosphate.monomerItem,
      phosphatePosition: 'right',
    });
  });

  it('does not identify an alias-only structural lookalike as a known preset', () => {
    const { manager } = createGraph(shapes[2]);
    const composition = recognizeMacroRnaPreset(manager, false)?.composition;
    if (!composition) throw new Error('Expected valid sugar/base fixture');
    const differentSugar = {
      ...composition.sugar,
      struct: composition.sugar.struct.clone(),
    };
    differentSugar.struct.atoms.forEach((atom) => {
      if (atom.label === 'C') atom.charge = 1;
    });

    expect(
      findExactRnaPreset(composition, [
        { ...composition, sugar: differentSugar, id: 'lookalike', name: 'R' },
        { ...composition, id: 'source', name: 'Known' },
      ]),
    ).toEqual({ id: 'source', properties: { name: 'Known' } });
  });

  it('finds exact targets independently of selection and excludes a lookalike', () => {
    const first = createGraph(shapes[3]);
    const second = createGraph(shapes[3]);
    const lookalike = createGraph(shapes[3]);
    lookalike.sugar.monomerItem.struct.atoms.forEach((atom) => {
      if (atom.label === 'C') atom.charge = 1;
    });
    for (const graph of [second, lookalike]) {
      graph.manager.monomers.forEach((monomer, id) => {
        first.manager.monomers.set(id, monomer);
        monomer.turnOffSelection();
      });
      graph.manager.polymerBonds.forEach((bond, id) => {
        first.manager.polymerBonds.set(id, bond);
      });
    }
    connect(
      first.manager,
      first.phosphate,
      AttachmentPointName.R2,
      second.sugar,
      AttachmentPointName.R1,
    );
    const selected = [...first.manager.selectedMonomers];
    const composition = recognizeMacroRnaPreset(
      first.manager,
      false,
    )?.composition;
    if (!composition) throw new Error('Expected selected middle-chain fixture');

    expect(findMacroRnaPresetTargets(first.manager, composition)).toEqual(
      [first, second].map(({ sugar, base, phosphate }) => ({
        editorType: EditorType.Macromolecules,
        monomerIds: {
          sugar: sugar.id,
          base: base.id,
          phosphate: phosphate.id,
          phosphatePosition: 'right',
        },
      })),
    );
    expect(first.manager.selectedMonomers).toEqual(selected);
  });
});
