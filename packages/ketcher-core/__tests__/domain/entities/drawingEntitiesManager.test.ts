import { vi } from 'vitest';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { peptideMonomerItem } from '../../mock-data';
import {
  Atom,
  Bond,
  SGroup,
  SGroupAttachmentPoint,
  Vec2,
} from 'domain/entities';
import { Peptide } from 'domain/entities/Peptide';
import {
  PolymerBondAddOperation,
  PolymerBondDeleteOperation,
} from 'application/editor/operations/polymerBond';
import { PolymerBond } from 'domain/entities/PolymerBond';
import {
  DrawingEntityHoverOperation,
  DrawingEntityMoveOperation,
  DrawingEntitySelectOperation,
} from 'application/editor/operations/drawingEntity';
import {
  MonomerAddOperation,
  MonomerDeleteOperation,
  MonomerHoverOperation,
} from 'application/editor/operations/monomer';
import { RenderersManager } from 'application/render/renderers/RenderersManager';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../helpers/dom';
import { CoreEditor } from 'application/editor';
import { MACROMOLECULES_BOND_TYPES } from 'domain/constants/bonds';
import { MacromoleculesConverter } from 'application/editor/MacromoleculesConverter';
import { INVALID } from 'domain/entities/BaseMicromoleculeEntity';
import { RxnArrowMode } from 'domain/entities/rxnArrow';
import { Struct } from 'domain/entities/struct';
import { KetMonomerClass } from 'domain/constants/monomers';
import {
  AttachmentPointName,
  type AmbiguousMonomerType,
  type MonomerItemType,
} from 'domain/types';
import { KetAmbiguousMonomerTemplateSubType } from 'application/formatters/types/ket';
import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import { isPeptideOrAmbiguousPeptide } from 'domain/helpers/monomers';

function createStructWithSGroup(type = SGroup.TYPES.MUL) {
  const struct = new Struct();
  const firstAtomId = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(0, 0) }),
  );
  const secondAtomId = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(1, 0) }),
  );
  struct.bonds.add(
    new Bond({
      begin: firstAtomId,
      end: secondAtomId,
      type: Bond.PATTERN.TYPE.SINGLE,
    }),
  );
  const sgroup = new SGroup(type);
  sgroup.data.fieldName = 'FieldName';
  sgroup.data.fieldValue = 'Value';
  const sgroupId = struct.sgroups.add(sgroup);
  struct.atomAddToSGroup(sgroupId, firstAtomId);
  struct.atomAddToSGroup(sgroupId, secondAtomId);
  struct.markFragments();

  return { struct, sgroup };
}

function createStructWithSplitSGroup(options?: { name?: string }) {
  const struct = new Struct();
  const firstAtomId = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(0, 0) }),
  );
  const secondAtomId = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(1, 0) }),
  );
  const thirdAtomId = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(5, 0) }),
  );
  const fourthAtomId = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(6, 0) }),
  );
  struct.bonds.add(
    new Bond({
      begin: firstAtomId,
      end: secondAtomId,
      type: Bond.PATTERN.TYPE.SINGLE,
    }),
  );
  struct.bonds.add(
    new Bond({
      begin: thirdAtomId,
      end: fourthAtomId,
      type: Bond.PATTERN.TYPE.SINGLE,
    }),
  );
  const sgroup = new SGroup(SGroup.TYPES.SUP);
  sgroup.data.name = options?.name ?? '';
  const sgroupId = struct.sgroups.add(sgroup);
  struct.atomAddToSGroup(sgroupId, firstAtomId);
  struct.atomAddToSGroup(sgroupId, secondAtomId);
  struct.atomAddToSGroup(sgroupId, thirdAtomId);
  struct.atomAddToSGroup(sgroupId, fourthAtomId);
  sgroup.addAttachmentPoint(
    new SGroupAttachmentPoint(firstAtomId, undefined, undefined, 1),
  );
  sgroup.addAttachmentPoint(
    new SGroupAttachmentPoint(thirdAtomId, undefined, undefined, 2),
  );
  struct.markFragments();

  return struct;
}

describe('Drawing Entities Manager', () => {
  const originalGetBBox = SVGElement.prototype.getBBox;

  beforeEach(() => {
    Object.defineProperty(SVGElement.prototype, 'getBBox', {
      configurable: true,
      value: vi.fn(() => ({ x: 0, y: 0, width: 10, height: 10 })),
    });
  });

  afterEach(() => {
    if (originalGetBBox) {
      Object.defineProperty(SVGElement.prototype, 'getBBox', {
        configurable: true,
        value: originalGetBBox,
      });
    } else {
      Reflect.deleteProperty(SVGElement.prototype, 'getBBox');
    }
  });

  it('should create monomer', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const command = drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      new Vec2(0, 0),
    );
    expect(command.operations.length).toEqual(1);
    expect(command.operations[0]).toBeInstanceOf(MonomerAddOperation);
    expect(drawingEntitiesManager.monomers.get(0)).toBeInstanceOf(Peptide);
  });

  it('should create polymer bond', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const { command, polymerBond } =
      drawingEntitiesManager.startPolymerBondCreation(
        new Peptide(peptideMonomerItem),
        new Vec2(0, 0),
        new Vec2(10, 10),
        MACROMOLECULES_BOND_TYPES.SINGLE,
      );
    expect(command.operations.length).toEqual(1);
    expect(command.operations[0]).toBeInstanceOf(PolymerBondAddOperation);
    expect(polymerBond).toBeInstanceOf(PolymerBond);
    expect(drawingEntitiesManager.polymerBonds.get(polymerBond.id)).toEqual(
      polymerBond,
    );
  });

  it('should create correct polymer bond when second monomer has only R2 point', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const firstPeptide = new Peptide(peptideMonomerItem);
    firstPeptide.attachmentPointsToBonds = { R1: null, R2: null };
    firstPeptide.potentialAttachmentPointsToBonds = { R1: null, R2: null };
    const secondPeptide = new Peptide(peptideMonomerItem);
    secondPeptide.attachmentPointsToBonds = { R2: null };
    secondPeptide.potentialAttachmentPointsToBonds = { R2: null };

    const { polymerBond } = drawingEntitiesManager.startPolymerBondCreation(
      firstPeptide,
      new Vec2(0, 0),
      new Vec2(10, 10),
      MACROMOLECULES_BOND_TYPES.SINGLE,
    );

    const resultingOperations =
      drawingEntitiesManager.intendToFinishBondCreation(
        secondPeptide,
        polymerBond,
        true,
      ).operations;

    expect(resultingOperations).toHaveLength(2);
    expect(resultingOperations[0]).toMatchObject({
      peptide: {
        potentialAttachmentPointsToBonds: {
          R1: polymerBond,
          R2: null,
        },
        attachmentPointsToBonds: {
          R1: null,
          R2: null,
        },
      },
    });
  });

  it('should delete peptide', () => {
    const editor = new CoreEditor({
      canvas: createPolymerEditorCanvas(),
      theme: {},
      renderersContainer: createRenderersManager(),
    });
    const drawingEntitiesManager = editor.drawingEntitiesManager;
    const renderersManager = new RenderersManager({ theme: {} });
    drawingEntitiesManager.addMonomer(peptideMonomerItem, new Vec2(0, 0));
    const peptide = Array.from(drawingEntitiesManager.monomers)[0][1];
    expect(peptide).toBeInstanceOf(Peptide);
    const command = drawingEntitiesManager.deleteMonomer(peptide);
    renderersManager.update(command);
    expect(command.operations.length).toEqual(1);
    expect(command.operations[0]).toBeInstanceOf(MonomerDeleteOperation);
    expect(drawingEntitiesManager.monomers.size).toEqual(0);
  });

  it('should delete polymer bond', () => {
    const editor = new CoreEditor({
      canvas: createPolymerEditorCanvas(),
      theme: {},
      renderersContainer: createRenderersManager(),
    });
    const drawingEntitiesManager = editor.drawingEntitiesManager;
    const renderersManager = new RenderersManager({ theme: {} });
    const { polymerBond } = drawingEntitiesManager.startPolymerBondCreation(
      new Peptide(peptideMonomerItem),
      new Vec2(0, 0),
      new Vec2(10, 10),
      MACROMOLECULES_BOND_TYPES.SINGLE,
    );
    expect(
      Array.from(drawingEntitiesManager.polymerBonds)[0][1],
    ).toBeInstanceOf(PolymerBond);
    const command = drawingEntitiesManager.deletePolymerBond(polymerBond);
    renderersManager.update(command);
    expect(command.operations.length).toEqual(1);
    expect(command.operations[0]).toBeInstanceOf(PolymerBondDeleteOperation);
    expect(drawingEntitiesManager.polymerBonds.size).toEqual(0);
  });

  it('should select drawing entity', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const drawingEntity = new Peptide(peptideMonomerItem);
    const command = drawingEntitiesManager.selectDrawingEntity(drawingEntity);
    expect(drawingEntity.selected).toBeTruthy();
    expect(command.operations.length).toEqual(1);
    expect(command.operations[0]).toBeInstanceOf(DrawingEntitySelectOperation);
  });

  it('should move peptide', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const renderersManager = new RenderersManager({ theme: {} });
    vi.spyOn(renderersManager, 'moveDrawingEntity').mockImplementation(
      () => {},
    );
    drawingEntitiesManager.addMonomer(peptideMonomerItem, new Vec2(0, 0));
    const peptide = Array.from(drawingEntitiesManager.monomers)[0][1];
    peptide.turnOnSelection();
    const command = drawingEntitiesManager.moveSelectedDrawingEntities(
      new Vec2(100, 200),
    );
    renderersManager.update(command);
    expect(peptide.position.x).toEqual(100);
    expect(peptide.position.y).toEqual(200);
    expect(command.operations.length).toEqual(1);
    expect(command.operations[0]).toBeInstanceOf(DrawingEntityMoveOperation);
  });

  it('should hover drawing entity', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const peptide = new Peptide(peptideMonomerItem);
    const command = drawingEntitiesManager.intendToSelectDrawingEntity(peptide);
    expect(peptide.hovered).toBeTruthy();
    expect(command.operations.length).toEqual(1);
    expect(command.operations[0]).toBeInstanceOf(DrawingEntityHoverOperation);
  });

  it('should cancel the intention of polymer bond creation and turn off hover', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();
    const peptide = new Peptide(peptideMonomerItem);
    drawingEntitiesManager.intendToSelectDrawingEntity(peptide);
    expect(peptide.hovered).toBeTruthy();
    const command =
      drawingEntitiesManager.cancelIntentionToFinishBondCreation(peptide);
    expect(peptide.hovered).toBeFalsy();
    expect(command.operations.length).toEqual(1);
    expect(command.operations[0]).toBeInstanceOf(MonomerHoverOperation);
  });

  it('should normalize invalid selection flags for reaction entities', () => {
    const drawingEntitiesManager = new DrawingEntitiesManager();

    drawingEntitiesManager.addRxnArrow(
      RxnArrowMode.OpenAngle,
      [new Vec2(0, 0), new Vec2(10, 0)],
      undefined,
      INVALID,
    );
    drawingEntitiesManager.addRxnPlus(new Vec2(5, 5), INVALID);

    expect(
      Array.from(drawingEntitiesManager.rxnArrows.values())[0],
    ).toMatchObject({
      initiallySelected: undefined,
    });
    expect(
      Array.from(drawingEntitiesManager.rxnPluses.values())[0],
    ).toMatchObject({
      initiallySelected: undefined,
    });

    const struct = new Struct();
    MacromoleculesConverter.convertDrawingEntitiesToStruct(
      drawingEntitiesManager,
      struct,
    );

    const rxnArrow = Array.from(struct.rxnArrows.values())[0];
    const rxnPlus = Array.from(struct.rxnPluses.values())[0];

    expect(rxnArrow.getInitiallySelected()).toBeUndefined();
    expect(rxnPlus.getInitiallySelected()).toBeUndefined();
  });

  it('should create macro S-group drawing entities for micromolecule fragments', () => {
    const editor = new CoreEditor({
      canvas: createPolymerEditorCanvas(),
      theme: {},
      renderersContainer: createRenderersManager(),
    });
    const { struct } = createStructWithSGroup();

    const { modelChanges } =
      MacromoleculesConverter.convertStructToDrawingEntities(
        struct,
        editor.drawingEntitiesManager,
      );

    expect(editor.drawingEntitiesManager.sgroups.size).toEqual(1);
    expect(
      [...editor.drawingEntitiesManager.sgroups.values()][0].sgroup.type,
    ).toBe(SGroup.TYPES.MUL);

    editor.renderersContainer.update(modelChanges);

    expect(editor.renderersContainer.sgroups.size).toEqual(1);
    expect(document.querySelector('[data-testid="s-group"]')).toBeTruthy();
    expect(document.querySelector('[data-label-text="1"]')).toBeTruthy();
  });

  it('should split disconnected superatom fragments with attachment points into separate macro molecules', () => {
    const editor = new CoreEditor({
      canvas: createPolymerEditorCanvas(),
      theme: {},
      renderersContainer: createRenderersManager(),
    });
    const struct = createStructWithSplitSGroup();

    MacromoleculesConverter.convertStructToDrawingEntities(
      struct,
      editor.drawingEntitiesManager,
    );

    const monomers = Array.from(
      editor.drawingEntitiesManager.monomers.values(),
    );

    expect(monomers).toHaveLength(2);
    monomers.forEach((monomer) => {
      const sgroup = monomer.monomerItem.struct.sgroups.get(0);

      expect(sgroup?.isSuperatomWithoutLabel).toBe(true);
      expect(sgroup?.getAttachmentPoints()).toHaveLength(1);
    });
  });

  it('should not group disconnected fragments by S-group when attachment points are split across fragments', () => {
    const struct = createStructWithSplitSGroup({ name: 'Split' });

    const groupedFragments =
      MacromoleculesConverter.getFragmentsGroupedBySgroup(struct);

    expect(groupedFragments).toHaveLength(2);
    groupedFragments.forEach((fragmentsGroup) => {
      expect(fragmentsGroup).toHaveLength(1);
    });
  });

  it('should store monomer expanded state as a boolean in converted S-groups', () => {
    const struct = new Struct();
    const monomer = new Peptide(peptideMonomerItem);
    monomer.monomerItem.expanded = undefined;

    const collapsedSGroup =
      MacromoleculesConverter.convertMonomerToMonomerMicromolecule(
        monomer,
        struct,
      );

    expect(collapsedSGroup.data.expanded).toBe(false);

    monomer.monomerItem.expanded = true;
    const expandedSGroup =
      MacromoleculesConverter.convertMonomerToMonomerMicromolecule(
        monomer,
        struct,
      );

    expect(expandedSGroup.data.expanded).toBe(true);
  });

  it('should render macro data S-group field values', () => {
    const editor = new CoreEditor({
      canvas: createPolymerEditorCanvas(),
      theme: {},
      renderersContainer: createRenderersManager(),
    });
    const { struct } = createStructWithSGroup(SGroup.TYPES.DAT);
    const { modelChanges } =
      MacromoleculesConverter.convertStructToDrawingEntities(
        struct,
        editor.drawingEntitiesManager,
      );

    editor.renderersContainer.update(modelChanges);

    expect(document.querySelector('[data-label-text="Value"]')).toBeTruthy();
    expect(
      [...editor.renderersContainer.sgroups.values()][0].labelTooltipText,
    ).toBe('FieldName=Value');
  });

  describe('getAntisenseBaseLabel', () => {
    it.each([
      ['A', false, 'U'],
      ['A', true, 'T'],
      ['C', false, 'G'],
      ['G', false, 'C'],
      ['T', false, 'A'],
      ['U', false, 'A'],
      ['X', false, undefined],
      ['X', true, undefined],
    ] as const)('maps %s (dna=%s) to %s', (label, isDnaAntisense, expected) => {
      expect(
        DrawingEntitiesManager.getAntisenseBaseLabel(label, isDnaAntisense),
      ).toBe(expected);
    });
  });

  describe('sequence formats export notices', () => {
    const monomerItem = (
      label: string,
      monomerClass: KetMonomerClass,
      naturalAnalog: string,
    ): MonomerItemType => ({
      ...peptideMonomerItem,
      label,
      props: {
        ...peptideMonomerItem.props,
        MonomerName: label,
        MonomerType:
          monomerClass === KetMonomerClass.AminoAcid ? 'PEPTIDE' : 'RNA',
        MonomerClass: monomerClass,
        MonomerNaturalAnalogCode: naturalAnalog,
      },
    });
    const aminoAcid = (label: string, naturalAnalog = label) =>
      monomerItem(label, KetMonomerClass.AminoAcid, naturalAnalog);

    const addChain = (
      drawingEntitiesManager: DrawingEntitiesManager,
      items: MonomerItemType[],
    ) => {
      const monomers = items.map((item, index) => {
        drawingEntitiesManager.addMonomer(item, new Vec2(index, 0));
        const monomer = [...drawingEntitiesManager.monomers.values()].at(-1);
        if (!(monomer instanceof Peptide)) {
          throw new TypeError(
            `Expected ${item.label} to be added as a peptide`,
          );
        }
        return monomer;
      });
      monomers.slice(1).forEach((monomer, index) => {
        drawingEntitiesManager.finishPolymerBondCreationModelChange(
          monomers[index],
          monomer,
          AttachmentPointName.R2,
          AttachmentPointName.R1,
        );
      });
      return monomers;
    };

    it('should not report anything for a linear chain of natural monomers', () => {
      const drawingEntitiesManager = new DrawingEntitiesManager();
      addChain(drawingEntitiesManager, [
        aminoAcid('C'),
        aminoAcid('A'),
        aminoAcid('T'),
      ]);

      expect(drawingEntitiesManager.hasConnectionsLostInSequenceFormats()).toBe(
        false,
      );
      expect(
        drawingEntitiesManager.hasModificationsLostInSequenceFormats(),
      ).toBe(false);
    });

    it('should report a side-chain connection', () => {
      const drawingEntitiesManager = new DrawingEntitiesManager();
      const [first, , third] = addChain(drawingEntitiesManager, [
        aminoAcid('C'),
        aminoAcid('A'),
        aminoAcid('C'),
      ]);
      drawingEntitiesManager.finishPolymerBondCreationModelChange(
        first,
        third,
        AttachmentPointName.R3,
        AttachmentPointName.R3,
      );

      expect(drawingEntitiesManager.hasConnectionsLostInSequenceFormats()).toBe(
        true,
      );
    });

    it('should not report a hydrogen bond between chains', () => {
      const drawingEntitiesManager = new DrawingEntitiesManager();
      const [first] = addChain(drawingEntitiesManager, [
        aminoAcid('C'),
        aminoAcid('A'),
      ]);
      const [second] = addChain(drawingEntitiesManager, [
        aminoAcid('C'),
        aminoAcid('A'),
      ]);
      drawingEntitiesManager.finishPolymerBondCreationModelChange(
        first,
        second,
        AttachmentPointName.HYDROGEN,
        AttachmentPointName.HYDROGEN,
        MACROMOLECULES_BOND_TYPES.HYDROGEN,
      );

      expect(drawingEntitiesManager.hasConnectionsLostInSequenceFormats()).toBe(
        false,
      );
    });

    it('should report a cyclic chain', () => {
      const drawingEntitiesManager = new DrawingEntitiesManager();
      const monomers = addChain(drawingEntitiesManager, [
        aminoAcid('C'),
        aminoAcid('A'),
        aminoAcid('T'),
      ]);
      drawingEntitiesManager.finishPolymerBondCreationModelChange(
        monomers[2],
        monomers[0],
        AttachmentPointName.R2,
        AttachmentPointName.R1,
      );

      expect(drawingEntitiesManager.hasConnectionsLostInSequenceFormats()).toBe(
        true,
      );
    });

    it('should report a modified amino acid', () => {
      const drawingEntitiesManager = new DrawingEntitiesManager();
      addChain(drawingEntitiesManager, [aminoAcid('A'), aminoAcid('Aib', 'X')]);

      expect(
        drawingEntitiesManager.hasModificationsLostInSequenceFormats(),
      ).toBe(true);
    });

    it('should skip an ambiguous monomer', () => {
      const drawingEntitiesManager = new DrawingEntitiesManager();
      const ambiguousItem: AmbiguousMonomerType = {
        label: 'X1',
        id: 'X1',
        isAmbiguous: true,
        subtype: KetAmbiguousMonomerTemplateSubType.ALTERNATIVES,
        options: [{ templateId: 'Aib' }, { templateId: 'Nle' }],
        monomers: [
          new Peptide(aminoAcid('Aib', 'X')),
          new Peptide(aminoAcid('Nle', 'X')),
        ],
      };
      drawingEntitiesManager.addMonomer(ambiguousItem, new Vec2(0, 0));
      const [monomer] = [...drawingEntitiesManager.monomers.values()];

      // Without the skip it would count: an ambiguous peptide that is not in
      // the library reports itself as a modification
      expect(monomer).toBeInstanceOf(AmbiguousMonomer);
      expect(isPeptideOrAmbiguousPeptide(monomer)).toBe(true);
      expect(monomer.isModification).toBe(true);
      expect(
        drawingEntitiesManager.hasModificationsLostInSequenceFormats(),
      ).toBe(false);
    });

    it.each([
      ['RNA base 5meC', '5meC', KetMonomerClass.Base, 'C', true],
      ['sugar mR', 'mR', KetMonomerClass.Sugar, 'R', true],
      ['phosphate sP', 'sP', KetMonomerClass.Phosphate, 'P', true],
      ['RNA sugar R', 'R', KetMonomerClass.Sugar, 'R', false],
      ['phosphate P', 'P', KetMonomerClass.Phosphate, 'P', false],
      ['DNA sugar dR', 'dR', KetMonomerClass.Sugar, 'R', false],
      ['amino acid dR', 'dR', KetMonomerClass.AminoAcid, 'R', true],
    ])(
      'should report modification for %s: %s',
      (_, label, monomerClass, naturalAnalog, expected) => {
        const drawingEntitiesManager = new DrawingEntitiesManager();
        drawingEntitiesManager.addMonomer(
          monomerItem(label, monomerClass, naturalAnalog),
          new Vec2(0, 0),
        );

        expect(
          drawingEntitiesManager.hasModificationsLostInSequenceFormats(),
        ).toBe(expected);
      },
    );
  });
});
