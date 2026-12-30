import { provideEditorInstance } from 'application/editor/editorSingleton';
import {
  type AmbiguousMonomerType,
  type MonomerItemType,
  type MonomerOrAmbiguousType,
  AttachmentPointName,
} from 'domain/types';
import { Vec2 } from 'domain/entities/vec2';
import { Command } from 'domain/entities/Command';
import type { DrawingEntity } from 'domain/entities/DrawingEntity';
import { getStructureBbox } from 'domain/entities/structureBbox';
import { PolymerBond } from 'domain/entities/PolymerBond';
import {
  type KetFileMultitailArrowNode,
  type LinkerSequenceNode,
  type RNABase,
  type RxnArrowMode,
  type SubChainNode,
  BaseMonomer,
  Chem,
  MonomerSequenceNode,
  Phosphate,
  Pool,
  SGroupForest,
  Struct,
  Sugar,
  UnsplitNucleotide,
} from 'domain/entities';
import { SGroup } from 'domain/entities/sgroup';
import type { BondCIP } from 'domain/entities/types';
import {
  AttachmentPointHoverOperation,
  MonomerAddOperation,
  MonomerDeleteOperation,
  MonomerHoverOperation,
  MonomerItemModifyOperation,
  MonomerMoveOperation,
} from 'application/editor/operations/monomer';
import {
  DrawingEntityHoverOperation,
  DrawingEntityMoveOperation,
  DrawingEntityRedrawOperation,
  DrawingEntitySelectOperation,
} from 'application/editor/operations/drawingEntity';
import {
  PolymerBondAddOperation,
  PolymerBondCancelCreationOperation,
  PolymerBondDeleteOperation,
  PolymerBondFinishCreationOperation,
  PolymerBondMoveOperation,
  PolymerBondShowInfoOperation,
  ReconnectPolymerBondOperation,
} from 'application/editor/operations/polymerBond';
import { monomerEntityFactory } from 'domain/helpers/monomerEntityFactory';
import { Coordinates } from 'application/editor/shared/coordinates';
import {
  getAllConnectedMonomersRecursively,
  isAmbiguousMonomerLibraryItem,
  isRnaBaseOrAmbiguousRnaBase,
  isPhosphateOrAmbiguousPhosphate,
  isSugarOrAmbiguousSugar,
  isValidNucleoside,
  isValidNucleotide,
} from 'domain/helpers/monomers';
import {
  type GrouppedChain,
  ChainsCollection,
} from 'domain/entities/monomer-chains/ChainsCollection';
import { SequenceRenderer } from 'application/render/renderers/sequence/SequenceRenderer';
import { Nucleoside } from './Nucleoside';
import { Nucleotide } from './Nucleotide';
import { MACROMOLECULES_BOND_TYPES } from 'domain/constants/bonds';
import { provideEditorSettings } from 'application/editor/editorSettings';
import { CanvasMatrix } from 'domain/entities/canvas-matrix/CanvasMatrix';
import { RecalculateCanvasMatrixOperation } from 'application/editor/operations/modes/snake';
import { Matrix } from 'domain/entities/canvas-matrix/Matrix';
import { Cell } from 'domain/entities/canvas-matrix/Cell';
import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import type { IKetTemplateConnection } from 'application/formatters/types/ket';
import { type AtomProperties, Atom } from 'domain/entities/CoreAtom';
import { Bond } from 'domain/entities/CoreBond';
import {
  AtomAddOperation,
  AtomDeleteOperation,
} from 'application/editor/operations/coreAtom/atom';
import {
  BondAddOperation,
  BondDeleteOperation,
} from 'application/editor/operations/coreBond/bond';
import { MonomerToAtomBond } from 'domain/entities/MonomerToAtomBond';
import {
  MonomerToAtomBondAddOperation,
  MonomerToAtomBondDeleteOperation,
} from 'application/editor/operations/monomerToAtomBond/monomerToAtomBond';
import {
  type CoreAtomLabel,
  HalfMonomerSize,
  SnakeLayoutCellWidth,
} from 'domain/constants';
import { isMonomerSgroupWithAttachmentPoints } from '../../utilities/monomers';
import { HydrogenBond } from 'domain/entities/HydrogenBond';
import {
  KetMonomerClass,
  MONOMER_CONST,
  RNA_DNA_NON_MODIFIED_PART,
  RnaDnaNaturalAnaloguesEnum,
  StandardAmbiguousRnaBase,
} from 'domain/constants/monomers';
import type { Chain } from 'domain/entities/monomer-chains/Chain';
import { ReinitializeModeOperation } from 'application/editor/operations/modes';
import { SnakeLayoutModel } from './snake-layout-model/SnakeLayoutModel';
import {
  type ISnakeLayoutMonomersNode,
  isTwoStrandedSnakeLayoutNode,
} from './snake-layout-model/types';
import { SugarWithBaseSnakeLayoutNode } from 'domain/entities/snake-layout-model/SugarWithBaseSnakeLayoutNode';
import { SingleMonomerSnakeLayoutNode } from 'domain/entities/snake-layout-model/SingleMonomerSnakeLayoutNode';
import { getRnaPartLibraryItem, type RnaCanvasHost } from 'domain/helpers/rna';
import { isRGroupAttachmentPointNumberingRequired } from 'domain/helpers/rGroupAttachmentPointNumbering';
import { assert, KetcherLogger, SettingsManager } from 'utilities';
import { EmptyMonomer } from 'domain/entities/EmptyMonomer';
import {
  RxnArrowAddOperation,
  RxnArrowDeleteOperation,
} from 'application/editor/operations/coreRxn/rxnArrow';
import { RxnArrow } from 'domain/entities/CoreRxnArrow';
import { MultitailArrow } from 'domain/entities/CoreMultitailArrow';
import {
  MultitailArrowAddOperation,
  MultitailArrowDeleteOperation,
} from 'application/editor/operations/coreRxn/multitailArrow';
import { getMonomerTemplateReferenceFromMonomerItem } from 'domain/serializers/ket/helpers';
import type { KetFileNode } from 'domain/serializers/serializers.types';
import { RxnPlus } from 'domain/entities/CoreRxnPlus';
import { SimpleObject } from 'domain/entities/CoreSimpleObject';
import type { SimpleObjectMode } from 'domain/entities/simpleObject';
import {
  SimpleObjectAddOperation,
  SimpleObjectDeleteOperation,
} from 'application/editor/operations/coreStaticObject/simpleObject';
import { Image } from 'domain/entities/CoreImage';
import { Text } from 'domain/entities/CoreText';
import {
  TextAddOperation,
  TextDeleteOperation,
  TextUpdateOperation,
} from 'application/editor/operations/coreStaticObject/text';
import {
  ImageAddOperation,
  ImageDeleteOperation,
} from 'application/editor/operations/coreStaticObject/image';
import { ResizeOperation } from 'application/editor/operations/coreStaticObject/resize';
import type { ResizableEntity } from 'domain/entities/ResizableEntity';
import {
  RxnPlusAddOperation,
  RxnPlusDeleteOperation,
} from 'application/editor/operations/coreRxn/rxnPlus';
import type { initiallySelectedType } from 'domain/entities/BaseMicromoleculeEntity';
import { MoleculeSnakeLayoutNode } from 'domain/entities/snake-layout-model/MoleculeSnakeLayoutNode';
import { CoreStereoFlag } from 'domain/entities/CoreStereoFlag';
import type { StereoFlag as StereoFlagEnum } from 'domain/entities/fragment';
import {
  StereoFlagAddOperation,
  StereoFlagDeleteOperation,
} from 'application/editor/operations/stereoFlag';
import { SGroupDrawingEntity } from 'domain/entities/SGroupDrawingEntity';
import {
  SGroupAddOperation,
  SGroupDeleteOperation,
} from 'application/editor/operations/coreSGroup/sgroup';
import { RGroupDrawingEntity } from 'domain/entities/RGroupDrawingEntity';
import {
  RGroupAddOperation,
  RGroupDeleteOperation,
  RGroupMemberAtomRemoveOperation,
  RGroupMergeOperation,
} from 'domain/operations/coreRGroup/rgroup';
import type { RGroupAttributes } from 'domain/entities/rgroup';
import { RGroupAttachmentPointDrawingEntity } from 'domain/entities/RGroupAttachmentPointDrawingEntity';
import {
  RGroupAttachmentPointAddOperation,
  RGroupAttachmentPointDeleteOperation,
} from 'domain/operations/coreRGroup/rgroupAttachmentPoint';
import type { RGroupAttachmentPointType } from 'domain/entities/rgroupAttachmentPoint';
import {
  collectMonomerBonds,
  computeReestablishableBonds,
} from 'application/editor/libraryItemDragDrop/replacementHelpers';
import type { IRnaPreset } from 'application/editor/tools/Tool';
import { getRnaPresetPhosphatePosition } from 'application/editor/tools/rnaPresetConnections';

const VERTICAL_DISTANCE_FROM_ROW_WITHOUT_RNA = SnakeLayoutCellWidth;
const VERTICAL_OFFSET_FROM_ROW_WITH_RNA = 142;
const UNSPLIT_NUCLEOTIDE_MONOMERS_AMOUNT = 3;

const SENSE_NATURAL_ANALOGUES = new Set<string>([
  RnaDnaNaturalAnaloguesEnum.ADENINE,
  RnaDnaNaturalAnaloguesEnum.CYTOSINE,
  RnaDnaNaturalAnaloguesEnum.GUANINE,
  RnaDnaNaturalAnaloguesEnum.THYMINE,
  RnaDnaNaturalAnaloguesEnum.URACIL,
]);

function isUnsplitNucleotideNode(
  node: SubChainNode,
): node is MonomerSequenceNode & { monomer: UnsplitNucleotide } {
  return (
    node instanceof MonomerSequenceNode &&
    node.monomer instanceof UnsplitNucleotide
  );
}

// Weighs a chain for the sense/antisense flip decision (see issue #5712, req. 2.2):
// an unsplit nucleotide represents a sugar+base+phosphate triplet, so it counts as
// three monomers, matching a split nucleotide of the same chain length.
const getAntisenseSizeWeight = (monomers: BaseMonomer[]) =>
  monomers.reduce(
    (amount, monomer) =>
      amount +
      (monomer instanceof UnsplitNucleotide
        ? UNSPLIT_NUCLEOTIDE_MONOMERS_AMOUNT
        : 1),
    0,
  );

export const SNAKE_LAYOUT_Y_OFFSET_BETWEEN_CHAINS =
  SnakeLayoutCellWidth * 2 + 30;
export const MONOMER_START_X_POSITION = 20 + SnakeLayoutCellWidth / 2;
export const MONOMER_START_Y_POSITION = 20 + SnakeLayoutCellWidth / 2;

type RnaPresetAdditionParams = {
  sugar: MonomerItemType;
  sugarPosition: Vec2;
  rnaBase: MonomerItemType | undefined;
  rnaBasePosition: Vec2 | undefined;
  phosphate: MonomerItemType | undefined;
  phosphatePosition: Vec2 | undefined;
  existingNode?: Nucleotide | Nucleoside | LinkerSequenceNode;
  connections?: IKetTemplateConnection[];
};

interface MonomerConnectedToSelection {
  monomerFromSelection: BaseMonomer;
  monomerConnectedToSelection: BaseMonomer;
  bond: PolymerBond;
}

type ArrowWithId = {
  arrowId?: number;
};

export class DrawingEntitiesManager {
  public monomers: Map<number, BaseMonomer> = new Map();
  public polymerBonds: Map<number, PolymerBond | HydrogenBond> = new Map();
  private readonly bondsMonomersOverlaps: Map<number, BaseMonomer> = new Map();
  public atoms: Map<number, Atom> = new Map();
  public bonds: Map<number, Bond> = new Map();
  public monomerToAtomBonds: Map<number, MonomerToAtomBond> = new Map();
  public rxnArrows: Map<number, RxnArrow> = new Map();
  public multitailArrows: Map<number, MultitailArrow> = new Map();
  public rxnPluses: Map<number, RxnPlus> = new Map();
  public simpleObjects: Map<number, SimpleObject> = new Map();
  public images: Map<number, Image> = new Map();
  public texts: Map<number, Text> = new Map();
  public stereoFlags: Map<number, CoreStereoFlag> = new Map();
  public sgroups: Map<number, SGroupDrawingEntity> = new Map();
  public rgroups: Map<number, RGroupDrawingEntity> = new Map();
  public rgroupAttachmentPoints: Map<
    number,
    RGroupAttachmentPointDrawingEntity
  > = new Map();

  public micromoleculesHiddenEntities: Struct = new Struct();
  public canvasMatrix?: CanvasMatrix;
  public snakeLayoutMatrix?: Matrix<Cell>;
  public antisenseMonomerToSenseChain: Map<BaseMonomer, Chain> = new Map();
  private nextArrowId = 0;

  private ensureArrowId<T extends ArrowWithId>(arrow: T): T {
    const arrowId = arrow.arrowId ?? this.nextArrowId;

    arrow.arrowId = arrowId;
    this.nextArrowId = Math.max(this.nextArrowId, arrowId + 1);

    return arrow;
  }

  private resetArrowIdCounter(): void {
    this.nextArrowId = 0;
  }

  private static normalizeInitiallySelected(
    initiallySelected?: initiallySelectedType,
  ): boolean | undefined {
    return typeof initiallySelected === 'boolean'
      ? initiallySelected
      : undefined;
  }

  public get bottomRightMonomerPosition(): Vec2 {
    let position: Vec2 | undefined;

    this.monomers.forEach((monomer) => {
      if (
        !position ||
        monomer.position.x + monomer.position.y > position.x + position.y
      ) {
        position = monomer.position;
      }
    });

    return position ?? new Vec2(0, 0, 0);
  }

  public get bottomLeftMonomerPosition(): Vec2 {
    const bbox = getStructureBbox(this.monomersArray);

    return new Vec2(bbox.left, bbox.bottom);
  }

  get selectedEntitiesArr() {
    const selectedEntities: DrawingEntity[] = [];
    this.allEntities.forEach(([, drawingEntity]) => {
      if (drawingEntity.selected) {
        selectedEntities.push(drawingEntity);
      }
    });
    return selectedEntities;
  }

  public get selectedEntities() {
    return this.allEntities.filter(
      ([, drawingEntity]) => drawingEntity.selected,
    );
  }

  public get selectedMonomers() {
    return this.monomersArray.filter((monomer) => monomer.selected);
  }

  public get selectedMicromoleculeEntities() {
    return this.selectedEntitiesArr.filter(
      (entity) =>
        !(
          entity instanceof BaseMonomer ||
          entity instanceof PolymerBond ||
          entity instanceof HydrogenBond
        ),
    );
  }

  public get externalConnectionsToSelection() {
    const connectedMonomers: MonomerConnectedToSelection[] = [];

    this.selectedMonomers.forEach((monomer) => {
      monomer.bonds.forEach((bond) => {
        if (
          !(bond instanceof PolymerBond || bond instanceof HydrogenBond) ||
          !bond.secondMonomer
        ) {
          return;
        }

        if (bond.firstMonomer === monomer && !bond.secondMonomer.selected) {
          connectedMonomers.push({
            monomerFromSelection: monomer,
            monomerConnectedToSelection: bond.secondMonomer,
            bond,
          });
        } else if (
          bond.secondMonomer === monomer &&
          !bond.firstMonomer.selected
        ) {
          connectedMonomers.push({
            monomerFromSelection: monomer,
            monomerConnectedToSelection: bond.firstMonomer,
            bond,
          });
        }
      });
    });

    return connectedMonomers;
  }

  public get allEntities() {
    return [
      ...(this.monomers as Map<number, DrawingEntity>),
      ...(this.polymerBonds as Map<number, DrawingEntity>),
      ...(this.monomerToAtomBonds as Map<number, DrawingEntity>),
      ...(this.atoms as Map<number, DrawingEntity>),
      ...(this.bonds as Map<number, DrawingEntity>),
      ...(this.rxnArrows as Map<number, DrawingEntity>),
      ...(this.multitailArrows as Map<number, DrawingEntity>),
      ...(this.rxnPluses as Map<number, DrawingEntity>),
      ...(this.simpleObjects as Map<number, DrawingEntity>),
      ...(this.images as Map<number, DrawingEntity>),
      ...(this.texts as Map<number, DrawingEntity>),
      ...(this.stereoFlags as Map<number, DrawingEntity>),
    ];
  }

  public get allEntitiesArray() {
    return this.allEntities.map(([, drawingEntity]) => drawingEntity);
  }

  public get hasDrawingEntities() {
    return this.allEntities.length > 0;
  }

  public get staticObjects(): DrawingEntity[] {
    return [
      ...this.rxnArrows.values(),
      ...this.multitailArrows.values(),
      ...this.rxnPluses.values(),
      ...this.simpleObjects.values(),
      ...this.images.values(),
      ...this.texts.values(),
    ];
  }

  public get hasOnlyStaticObjects() {
    return (
      this.hasDrawingEntities &&
      this.allEntities.length === this.staticObjects.length
    );
  }

  public get hasMonomers() {
    const monomers = [...this.monomers.values()].filter(
      (monomer) =>
        !monomer.monomerItem.props.isMicromoleculeFragment ||
        isMonomerSgroupWithAttachmentPoints(monomer),
    );

    return monomers.length > 0;
  }

  public get allBondsToMonomers() {
    return [
      ...(this.polymerBonds as Map<number, PolymerBond>),
      ...this.monomerToAtomBonds,
    ];
  }

  public deleteSelectedEntities() {
    const mergedCommand = new Command();
    this.selectedEntities.forEach(([, drawingEntity]) => {
      const command = this.deleteDrawingEntity(drawingEntity);
      mergedCommand.merge(command);
    });
    return mergedCommand;
  }

  public deleteAllEntities() {
    const mergedCommand = new Command();
    this.allEntities.forEach(([, drawingEntity]) => {
      const command = this.deleteDrawingEntity(drawingEntity, false);
      mergedCommand.merge(command);
    });
    this.sgroups.forEach((sgroup) => {
      mergedCommand.merge(this.deleteSGroup(sgroup));
    });
    this.rgroups.forEach((rgroupDrawingEntity) => {
      mergedCommand.merge(this.deleteRGroup(rgroupDrawingEntity));
    });
    this.rgroupAttachmentPoints.forEach(
      (rgroupAttachmentPointDrawingEntity) => {
        mergedCommand.merge(
          this.deleteRGroupAttachmentPoint(rgroupAttachmentPointDrawingEntity),
        );
      },
    );
    this.clearMicromoleculesHiddenEntities();
    this.resetArrowIdCounter();
    return mergedCommand;
  }

  public addMonomerChangeModel(
    monomerItem: MonomerOrAmbiguousType,
    position: Vec2,
    _monomer?: BaseMonomer,
  ) {
    if (_monomer) {
      this.monomers.set(_monomer.id, _monomer);
      return _monomer;
    }

    const newMonomer = this.createMonomer(monomerItem, position);

    newMonomer.moveAbsolute(position);
    this.monomers.set(newMonomer.id, newMonomer);

    return newMonomer;
  }

  public createMonomer(
    monomerItem: MonomerOrAmbiguousType,
    position: Vec2,
    shouldGenerateId = true,
  ) {
    if (isAmbiguousMonomerLibraryItem(monomerItem)) {
      return new AmbiguousMonomer(monomerItem, position, shouldGenerateId);
    } else {
      const [Monomer] = monomerEntityFactory(monomerItem);

      return new Monomer(monomerItem, position, {
        generateId: shouldGenerateId,
      });
    }
  }

  public updateMonomerItem(
    monomer: BaseMonomer,
    monomerItemNew: MonomerItemType,
  ) {
    const initialMonomer = this.monomers.get(monomer.id);
    if (!initialMonomer) return monomer;
    initialMonomer.monomerItem = Object.isFrozen(monomerItemNew)
      ? { ...monomerItemNew }
      : monomerItemNew;
    initialMonomer.recalculateAttachmentPoints();
    this.monomers.set(monomer.id, initialMonomer);
    return initialMonomer;
  }

  public addMonomer(
    monomerItem: MonomerOrAmbiguousType,
    position: Vec2,
    _monomer?: BaseMonomer,
  ) {
    const command = new Command();
    let addMonomerChangeModelCallback = this.addMonomerChangeModel.bind(
      this,
      monomerItem,
      position,
    );
    if (_monomer) {
      addMonomerChangeModelCallback = addMonomerChangeModelCallback.bind(
        this,
        _monomer,
      );
    }
    const operation = new MonomerAddOperation(
      addMonomerChangeModelCallback,
      this.deleteMonomerChangeModel.bind(this),
    );

    command.addOperation(operation);

    return command;
  }

  public deleteDrawingEntity(
    drawingEntity: DrawingEntity,
    shouldDeleteConnectedEntities = true,
    shouldForce = false,
  ) {
    if (drawingEntity instanceof BaseMonomer) {
      return this.deleteMonomer(
        drawingEntity,
        shouldDeleteConnectedEntities,
        shouldForce,
      );
    } else if (
      drawingEntity instanceof PolymerBond ||
      drawingEntity instanceof HydrogenBond
    ) {
      return this.deletePolymerBond(drawingEntity);
    } else if (drawingEntity instanceof MonomerToAtomBond) {
      return this.deleteMonomerToAtomBond(drawingEntity);
    } else if (drawingEntity instanceof Bond) {
      return this.deleteBond(drawingEntity);
    } else if (drawingEntity instanceof Atom) {
      return this.deleteAtom(drawingEntity, shouldDeleteConnectedEntities);
    } else if (drawingEntity instanceof RxnArrow) {
      return this.deleteRxnArrow(drawingEntity);
    } else if (drawingEntity instanceof MultitailArrow) {
      return this.deleteMultitailArrow(drawingEntity);
    } else if (drawingEntity instanceof RxnPlus) {
      return this.deleteRxnPlus(drawingEntity);
    } else if (drawingEntity instanceof SimpleObject) {
      return this.deleteSimpleObject(drawingEntity);
    } else if (drawingEntity instanceof Image) {
      return this.deleteImage(drawingEntity);
    } else if (drawingEntity instanceof Text) {
      return this.deleteText(drawingEntity);
    } else if (drawingEntity instanceof CoreStereoFlag) {
      return this.deleteStereoFlag(drawingEntity);
    } else {
      return new Command();
    }
  }

  public selectDrawingEntity(drawingEntity: DrawingEntity) {
    const command = this.unselectAllDrawingEntities();

    drawingEntity.turnOnSelection();
    command.merge(this.createDrawingEntitySelectionCommand(drawingEntity));

    // Sync stereo flag selection with monomer selection
    command.merge(this.syncStereoFlagsSelectionWithMonomers());

    return command;
  }

  private selectDrawingEntitiesModelChange(drawingEntity: DrawingEntity) {
    drawingEntity.turnOnSelection();
  }

  public selectDrawingEntities(drawingEntities: DrawingEntity[]) {
    const command = this.unselectAllDrawingEntities();
    drawingEntities.forEach((drawingEntity: DrawingEntity) => {
      drawingEntity.turnOnSelection();
      const operation = new DrawingEntitySelectOperation(
        drawingEntity,
        this.selectDrawingEntitiesModelChange.bind(this, drawingEntity),
      );
      command.addOperation(operation);
    });

    // Sync stereo flag selection with monomer selection
    command.merge(this.syncStereoFlagsSelectionWithMonomers());

    return command;
  }

  public createDrawingEntitySelectionCommand(drawingEntity: DrawingEntity) {
    const command = new Command();

    const selectionCommand = new DrawingEntitySelectOperation(drawingEntity);
    command.addOperation(selectionCommand);

    return command;
  }

  public unselectAllDrawingEntities() {
    const command = new Command();

    this.allEntities.forEach(([, drawingEntity]) => {
      if (drawingEntity.selected) {
        command.merge(this.unselectDrawingEntity(drawingEntity));
      }
    });

    const editor = provideEditorInstance();
    editor.events.selectEntities.dispatch(
      this.selectedEntities.map((entity) => entity[1]),
    );

    return command;
  }

  public unselectDrawingEntity(drawingEntity: DrawingEntity) {
    const command = new Command();
    drawingEntity.turnOffSelection();
    command.addOperation(new DrawingEntitySelectOperation(drawingEntity));
    return command;
  }

  public selectAllDrawingEntities() {
    const command = new Command();

    this.allEntities.forEach(([, drawingEntity]) => {
      if (drawingEntity.selected) {
        return;
      }

      drawingEntity.turnOnSelection();
      const operation = new DrawingEntitySelectOperation(drawingEntity);
      command.addOperation(operation);
    });

    command.merge(this.syncStereoFlagsSelectionWithMonomers());

    const editor = provideEditorInstance();
    editor.events.selectEntities.dispatch(
      this.selectedEntities.map((entity) => entity[1]),
    );

    return command;
  }

  public addDrawingEntitiesToSelection(drawingEntities: DrawingEntity[]) {
    const command = new Command();
    drawingEntities.forEach((drawingEntity: DrawingEntity) => {
      if (drawingEntity.selected) {
        drawingEntity.turnOffSelection();
      } else {
        drawingEntity.turnOnSelection();
      }
      command.addOperation(new DrawingEntitySelectOperation(drawingEntity));
    });
    command.merge(this.syncStereoFlagsSelectionWithMonomers());
    return command;
  }

  public moveDrawingEntityModelChange(
    drawingEntity: DrawingEntity,
    offset?: Vec2,
  ) {
    if (
      drawingEntity instanceof PolymerBond ||
      drawingEntity instanceof HydrogenBond
    ) {
      drawingEntity.moveToLinkedEntities();
      drawingEntity.isOverlappedByMonomer =
        this.checkBondForOverlapsByMonomers(drawingEntity);
    } else if (drawingEntity instanceof Bond) {
      drawingEntity.moveToLinkedAtoms();
    } else if (drawingEntity instanceof MonomerToAtomBond) {
      drawingEntity.moveToLinkedEntities();
    } else {
      assert(offset);
      drawingEntity.moveRelative(offset);
      if (
        drawingEntity instanceof BaseMonomer &&
        isMonomerSgroupWithAttachmentPoints(drawingEntity)
      ) {
        this.moveChemAtomsPoint(drawingEntity, offset);
      }
    }

    return drawingEntity;
  }

  private moveChemAtomsPoint(drawingEntity: BaseMonomer, offset?: Vec2) {
    if (!offset || !drawingEntity.monomerItem.props.isMicromoleculeFragment) {
      return;
    }

    drawingEntity.monomerItem.struct.atoms.forEach((atom) => {
      atom.pp.add_(offset);
    });

    drawingEntity.monomerItem.struct.sgroups.forEach((sgroup) => {
      sgroup.pp?.add_(offset);
    });
  }

  public moveSelectedDrawingEntities(
    partOfMovementOffset: Vec2,
    fullMovementOffset?: Vec2,
  ) {
    const command = new Command();

    [
      ...this.atoms.values(),
      ...this.monomers.values(),
      ...this.rxnArrows.values(),
      ...this.multitailArrows.values(),
      ...this.rxnPluses.values(),
      ...this.simpleObjects.values(),
      ...this.images.values(),
      ...this.texts.values(),
      ...this.stereoFlags.values(),
    ].forEach((drawingEntity) => {
      if (
        drawingEntity instanceof BaseMonomer &&
        drawingEntity.monomerItem.props.isMicromoleculeFragment &&
        !isMonomerSgroupWithAttachmentPoints(drawingEntity)
      ) {
        return;
      }

      if (drawingEntity.selected) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            partOfMovementOffset,
            fullMovementOffset,
          ),
        );
      }
    });

    this.polymerBonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.firstMonomer.selected ||
        drawingEntity.secondMonomer?.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            partOfMovementOffset,
            fullMovementOffset,
          ),
        );
      }
    });

    this.monomerToAtomBonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.monomer.selected ||
        drawingEntity.atom.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            partOfMovementOffset,
            fullMovementOffset,
          ),
        );
      }
    });

    this.bonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.firstAtom.selected ||
        drawingEntity.secondAtom.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            partOfMovementOffset,
            fullMovementOffset,
          ),
        );
      }
    });

    return command;
  }

  public rotateSelectedDrawingEntities(
    center: Vec2,
    angleInDegrees: number,
    isPartialRotation = true,
  ) {
    const command = new Command();

    [
      ...this.atoms.values(),
      ...this.monomers.values(),
      ...this.rxnArrows.values(),
      ...this.multitailArrows.values(),
      ...this.rxnPluses.values(),
    ].forEach((drawingEntity) => {
      if (
        drawingEntity instanceof BaseMonomer &&
        drawingEntity.monomerItem.props.isMicromoleculeFragment &&
        !isMonomerSgroupWithAttachmentPoints(drawingEntity)
      ) {
        return;
      }

      if (!drawingEntity.selected) {
        return;
      }

      const newPosition = drawingEntity.position.rotateAroundOrigin(
        angleInDegrees,
        center,
      );
      const positionDelta = newPosition.sub(drawingEntity.position);

      command.merge(
        isPartialRotation
          ? this.createDrawingEntityMovingCommand(drawingEntity, positionDelta)
          : this.createDrawingEntityMovingCommand(
              drawingEntity,
              positionDelta,
              positionDelta,
            ),
      );
    });

    this.polymerBonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.firstMonomer.selected ||
        drawingEntity.secondMonomer?.selected
      ) {
        command.addOperation(this.movePolymerBond(drawingEntity));
      }
    });

    this.monomerToAtomBonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.monomer.selected ||
        drawingEntity.atom.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            new Vec2(0, 0),
            new Vec2(0, 0),
          ),
        );
      }
    });

    this.bonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.firstAtom.selected ||
        drawingEntity.secondAtom.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            new Vec2(0, 0),
            new Vec2(0, 0),
          ),
        );
      }
    });

    return command;
  }

  public flipSelectedDrawingEntities(flipDirection: 'horizontal' | 'vertical') {
    const command = new Command();
    const center = this.getSelectedEntitiesCenter();
    const zeroOffset = new Vec2(0, 0);

    if (!center) {
      return command;
    }

    [
      ...this.atoms.values(),
      ...this.monomers.values(),
      ...this.rxnArrows.values(),
      ...this.multitailArrows.values(),
      ...this.rxnPluses.values(),
    ].forEach((drawingEntity) => {
      if (
        drawingEntity instanceof BaseMonomer &&
        drawingEntity.monomerItem.props.isMicromoleculeFragment &&
        !isMonomerSgroupWithAttachmentPoints(drawingEntity)
      ) {
        return;
      }

      if (!drawingEntity.selected) {
        return;
      }

      const newPosition =
        flipDirection === 'horizontal'
          ? new Vec2(
              center.x - (drawingEntity.position.x - center.x),
              drawingEntity.position.y,
            )
          : new Vec2(
              drawingEntity.position.x,
              center.y - (drawingEntity.position.y - center.y),
            );

      const positionDelta = newPosition.sub(drawingEntity.position);
      command.merge(
        this.createDrawingEntityMovingCommand(
          drawingEntity,
          positionDelta,
          positionDelta,
        ),
      );
    });

    this.polymerBonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.firstMonomer.selected ||
        drawingEntity.secondMonomer?.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            zeroOffset,
            zeroOffset,
          ),
        );
      }
    });

    this.monomerToAtomBonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.monomer.selected ||
        drawingEntity.atom.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            zeroOffset,
            zeroOffset,
          ),
        );
      }
    });

    this.bonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.firstAtom.selected ||
        drawingEntity.secondAtom.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            zeroOffset,
            zeroOffset,
          ),
        );
      }
    });

    return command;
  }

  public getSelectedEntitiesBoundingBox() {
    const selectedEntities = this.selectedEntitiesArr;
    return selectedEntities.length === 0
      ? null
      : getStructureBbox(selectedEntities);
  }

  public getSelectedEntitiesCenter(): Vec2 | null {
    const bbox = this.getSelectedEntitiesBoundingBox();
    return bbox
      ? new Vec2(bbox.left + bbox.width / 2, bbox.top + bbox.height / 2)
      : null;
  }

  public createDrawingEntityMovingCommand(
    drawingEntity: DrawingEntity,
    partOfMovementOffset: Vec2,
    fullMovementOffset?: Vec2,
  ) {
    const command = new Command();

    const movingCommand = new DrawingEntityMoveOperation(
      this.moveDrawingEntityModelChange.bind(
        this,
        drawingEntity,
        partOfMovementOffset,
      ),
      this.moveDrawingEntityModelChange.bind(
        this,
        drawingEntity,
        fullMovementOffset
          ? fullMovementOffset.negated()
          : partOfMovementOffset.negated(),
      ),
      this.moveDrawingEntityModelChange.bind(
        this,
        drawingEntity,
        fullMovementOffset || partOfMovementOffset,
      ),
      drawingEntity,
    );
    command.addOperation(movingCommand);

    return command;
  }

  public createDrawingEntityRedrawCommand(
    drawingEntityRedrawModelChange: () => DrawingEntity,
    invertDrawingEntityRedrawModelChange: () => DrawingEntity,
  ) {
    const command = new Command();

    const redrawCommand = new DrawingEntityRedrawOperation(
      drawingEntityRedrawModelChange,
      invertDrawingEntityRedrawModelChange,
    );
    command.addOperation(redrawCommand);

    return command;
  }

  private deleteMonomerChangeModel(monomer: BaseMonomer) {
    this.monomers.delete(monomer.id);
  }

  public deleteMonomer(
    monomer: BaseMonomer,
    shouldDeleteConnectedBonds = true,
    shouldForce = false,
  ) {
    const command = new Command();

    if (monomer instanceof EmptyMonomer) {
      return command;
    }

    const operation = new MonomerDeleteOperation(
      monomer,
      this.addMonomerChangeModel.bind(
        this,
        monomer.monomerItem,
        monomer.position,
      ),
      this.deleteMonomerChangeModel.bind(this),
    );
    command.addOperation(operation);

    if (shouldDeleteConnectedBonds && monomer.hasBonds) {
      monomer.forEachBond((bond) => {
        // Do not delete connected bond if it is selected because it is done deleteDrawingEntity method
        // This check helps to avoid operations duplication
        if (bond.selected && !shouldForce) return;

        if (bond instanceof PolymerBond || bond instanceof HydrogenBond) {
          // We need to remove connected bond when doing a group selection even if it is not selected
          // and mark it as selected to avoid operations duplication
          bond.turnOnSelection();
          command.merge(this.deletePolymerBond(bond));
        } else {
          command.merge(this.deleteMonomerToAtomBond(bond));
        }
      });
    }

    return command;
  }

  public modifyMonomerItem(
    monomer: BaseMonomer,
    monomerItemNew: MonomerItemType,
  ) {
    const command = new Command();
    const operation = new MonomerItemModifyOperation(
      monomer,
      this.updateMonomerItem.bind(this, monomer, monomerItemNew),
      this.updateMonomerItem.bind(this, monomer, monomer.monomerItem),
    );
    command.addOperation(operation);

    return command;
  }

  public selectIfLocatedInRectangle(
    rectangleTopLeftPoint: Vec2,
    rectangleBottomRightPoint: Vec2,
    previousSelectedEntities: [number, DrawingEntity][],
    isShiftKeyPressed = false,
  ) {
    const command = new Command();
    this.allEntities.forEach(([, drawingEntity]) => {
      if (
        drawingEntity instanceof Chem &&
        drawingEntity.monomerItem.props.isMicromoleculeFragment &&
        !isMonomerSgroupWithAttachmentPoints(drawingEntity)
      ) {
        return;
      }

      const isPreviousSelected = previousSelectedEntities.find(
        ([, entity]) => entity === drawingEntity,
      );

      let isValueChanged;
      const editor = provideEditorInstance();
      isValueChanged =
        editor.mode.modeName === 'sequence-layout-mode' &&
        drawingEntity instanceof PolymerBond
          ? this.checkBondSelectionForSequenceMode(drawingEntity)
          : drawingEntity.selectIfLocatedInRectangle(
              rectangleTopLeftPoint,
              rectangleBottomRightPoint,
              !!isPreviousSelected,
              isShiftKeyPressed,
            );
      if (!isValueChanged) {
        return;
      }

      const selectionCommand =
        this.createDrawingEntitySelectionCommand(drawingEntity);

      command.merge(selectionCommand);
    });

    // Sync stereo flag selection with monomer selection
    command.merge(this.syncStereoFlagsSelectionWithMonomers());

    return command;
  }

  public selectIfLocatedInPolygon(
    polygonPoints: Vec2[],
    previousSelectedEntities: [number, DrawingEntity][],
    isShiftKeyPressed = false,
  ) {
    const command = new Command();
    this.allEntities.forEach(([, drawingEntity]) => {
      if (
        drawingEntity instanceof Chem &&
        drawingEntity.monomerItem.props.isMicromoleculeFragment &&
        !isMonomerSgroupWithAttachmentPoints(drawingEntity)
      ) {
        return;
      }

      const isPreviousSelected = previousSelectedEntities.find(
        ([, entity]) => entity === drawingEntity,
      );

      let isValueChanged;
      const editor = provideEditorInstance();
      isValueChanged =
        editor.mode.modeName === 'sequence-layout-mode' &&
        drawingEntity instanceof PolymerBond
          ? this.checkBondSelectionForSequenceMode(drawingEntity)
          : drawingEntity.selectIfLocatedInPolygon(
              polygonPoints,
              !!isPreviousSelected,
              isShiftKeyPressed,
            );
      if (!isValueChanged) {
        return;
      }

      const selectionCommand =
        this.createDrawingEntitySelectionCommand(drawingEntity);

      command.merge(selectionCommand);
    });

    // Sync stereo flag selection with monomer selection
    command.merge(this.syncStereoFlagsSelectionWithMonomers());

    return command;
  }

  /**
  Syncs stereo flag selection with their associated monomers.
  When a monomer is selected, its stereo flag should also be selected.
  */
  public syncStereoFlagsSelectionWithMonomers(): Command {
    const command = new Command();

    this.stereoFlags.forEach((stereoFlag) => {
      const relatedMonomer = stereoFlag.relatedMonomer;
      const monomerAtoms = [...this.atoms.values()].filter(
        (atom) => atom.monomer === relatedMonomer,
      );
      const allMonomerAtomsSelected =
        monomerAtoms.length > 0 && monomerAtoms.every((atom) => atom.selected);
      const shouldBeSelected =
        relatedMonomer.selected || allMonomerAtomsSelected;

      if (stereoFlag.selected === shouldBeSelected) {
        return;
      }

      if (shouldBeSelected) {
        stereoFlag.turnOnSelection();
      } else {
        stereoFlag.turnOffSelection();
      }
      command.merge(this.createDrawingEntitySelectionCommand(stereoFlag));
    });

    return command;
  }

  private checkBondSelectionForSequenceMode(bond: PolymerBond) {
    const previousSelectedValue = bond.selected;
    if (bond.firstMonomer.selected && bond.secondMonomer?.selected) {
      bond.turnOnSelection();
    } else {
      bond.turnOffSelection();
    }
    return previousSelectedValue !== bond.selected;
  }

  public startPolymerBondCreationChangeModel(
    firstMonomer,
    startPosition,
    endPosition,
    bondType = MACROMOLECULES_BOND_TYPES.SINGLE,
    _polymerBond?: PolymerBond | HydrogenBond,
  ) {
    if (_polymerBond) {
      this.polymerBonds.set(_polymerBond.id, _polymerBond);
      return _polymerBond;
    }

    const polymerBond =
      bondType === MACROMOLECULES_BOND_TYPES.HYDROGEN
        ? new HydrogenBond(firstMonomer)
        : new PolymerBond(firstMonomer);
    this.polymerBonds.set(polymerBond.id, polymerBond);
    // If we started from a specific AP, we need to 'attach' the bond to the first monomer
    if (firstMonomer.chosenFirstAttachmentPointForBond) {
      const startBondAttachmentPoint = firstMonomer.startBondAttachmentPoint;
      firstMonomer.setBond(startBondAttachmentPoint, polymerBond);
      firstMonomer.setPotentialBond(startBondAttachmentPoint, polymerBond);
    }
    polymerBond.moveBondStartAbsolute(startPosition.x, startPosition.y);
    polymerBond.moveBondEndAbsolute(endPosition.x, endPosition.y);
    return polymerBond;
  }

  public startPolymerBondCreation(
    firstMonomer: BaseMonomer,
    startPosition: Vec2,
    endPosition: Vec2,
    bondType: MACROMOLECULES_BOND_TYPES,
  ) {
    const command = new Command();

    const operation = new PolymerBondAddOperation(
      this.startPolymerBondCreationChangeModel.bind(
        this,
        firstMonomer,
        startPosition,
        endPosition,
        bondType,
      ),
      this.deletePolymerBondChangeModel.bind(this),
    );

    command.addOperation(operation);

    return { command, polymerBond: operation.polymerBond };
  }

  public deletePolymerBondChangeModel(polymerBond: PolymerBond | HydrogenBond) {
    if (this.polymerBonds.get(polymerBond.id) !== polymerBond) {
      return;
    }

    this.polymerBonds.delete(polymerBond.id);

    const firstMonomerAttachmentPoint =
      polymerBond.firstMonomer.getAttachmentPointByBond(polymerBond);
    const secondMonomerAttachmentPoint =
      polymerBond.secondMonomer?.getAttachmentPointByBond(polymerBond);
    polymerBond.firstMonomer.removePotentialBonds();
    polymerBond.secondMonomer?.removePotentialBonds();
    polymerBond.firstMonomer.turnOffSelection();
    polymerBond.secondMonomer?.turnOffSelection();
    if (firstMonomerAttachmentPoint || polymerBond instanceof HydrogenBond) {
      polymerBond.firstMonomer.unsetBond(
        firstMonomerAttachmentPoint,
        polymerBond,
      );
    }
    if (secondMonomerAttachmentPoint || polymerBond instanceof HydrogenBond) {
      polymerBond.secondMonomer?.unsetBond(
        secondMonomerAttachmentPoint,
        polymerBond,
      );
    }
  }

  public deletePolymerBond(polymerBond: PolymerBond | HydrogenBond) {
    const command = new Command();
    const firstAttachmentPoint =
      polymerBond.firstMonomer.getAttachmentPointByBond(
        polymerBond,
      ) as AttachmentPointName;
    const secondAttachmentPoint =
      polymerBond.secondMonomer?.getAttachmentPointByBond(
        polymerBond,
      ) as AttachmentPointName;

    const operation = new PolymerBondDeleteOperation(
      polymerBond,
      this.deletePolymerBondChangeModel.bind(this, polymerBond),
      (_polymerBond?: PolymerBond | HydrogenBond) =>
        this.finishPolymerBondCreationModelChange(
          polymerBond.firstMonomer,
          polymerBond.secondMonomer as BaseMonomer,
          firstAttachmentPoint,
          secondAttachmentPoint,
          MACROMOLECULES_BOND_TYPES.SINGLE,
          _polymerBond,
        ),
    );
    command.addOperation(operation);

    return command;
  }

  public cancelPolymerBondCreation(
    polymerBond: PolymerBond,
    secondMonomer?: BaseMonomer,
  ) {
    this.polymerBonds.delete(polymerBond.id);
    const command = new Command();
    polymerBond.firstMonomer.removeBond(polymerBond);
    polymerBond.firstMonomer.removePotentialBonds(true);
    polymerBond.firstMonomer.turnOffSelection();
    polymerBond.firstMonomer.turnOffHover();
    polymerBond.firstMonomer.turnOffAttachmentPointsVisibility();

    secondMonomer?.turnOffSelection();
    secondMonomer?.turnOffHover();
    secondMonomer?.turnOffAttachmentPointsVisibility();
    const operation = new PolymerBondCancelCreationOperation(
      polymerBond,
      secondMonomer,
    );
    command.addOperation(operation);

    return command;
  }

  public movePolymerBond(polymerBond: PolymerBond, position?: Vec2) {
    const command = new Command();

    if (position) {
      polymerBond.moveBondEndAbsolute(position.x, position.y);
    } else {
      polymerBond.moveToLinkedEntities();
    }

    const operation = new PolymerBondMoveOperation(polymerBond);

    command.addOperation(operation);

    return command;
  }

  public finishPolymerBondCreationModelChange(
    firstMonomer: BaseMonomer,
    secondMonomer: BaseMonomer,
    firstMonomerAttachmentPoint: AttachmentPointName,
    secondMonomerAttachmentPoint: AttachmentPointName,
    bondType?: MACROMOLECULES_BOND_TYPES,
    _polymerBond?: PolymerBond,
  ) {
    if (_polymerBond) {
      this.polymerBonds.set(_polymerBond.id, _polymerBond);
      firstMonomer.setBond(firstMonomerAttachmentPoint, _polymerBond);
      secondMonomer.setBond(secondMonomerAttachmentPoint, _polymerBond);
      return _polymerBond;
    }

    const isHydrogenBond = bondType === MACROMOLECULES_BOND_TYPES.HYDROGEN;
    const polymerBond = isHydrogenBond
      ? new HydrogenBond(firstMonomer)
      : new PolymerBond(firstMonomer);
    this.polymerBonds.set(polymerBond.id, polymerBond);
    polymerBond.setSecondMonomer(secondMonomer);
    polymerBond.firstMonomer.setBond(firstMonomerAttachmentPoint, polymerBond);
    assert(polymerBond.secondMonomer);
    polymerBond.secondMonomer.setBond(
      secondMonomerAttachmentPoint,
      polymerBond,
    );

    polymerBond.firstMonomer.removePotentialBonds(true);
    polymerBond.secondMonomer.removePotentialBonds(true);
    polymerBond.firstMonomer.setChosenFirstAttachmentPoint(null);
    polymerBond.secondMonomer?.setChosenSecondAttachmentPoint(null);
    polymerBond.moveToLinkedEntities();
    polymerBond.firstMonomer.turnOffSelection();
    polymerBond.firstMonomer.turnOffHover();
    polymerBond.firstMonomer.turnOffAttachmentPointsVisibility();
    polymerBond.secondMonomer.turnOffSelection();
    polymerBond.secondMonomer.turnOffHover();
    polymerBond.secondMonomer.turnOffAttachmentPointsVisibility();
    polymerBond.turnOffHover();

    return polymerBond;
  }

  public finishPolymerBondCreation(
    polymerBond: PolymerBond,
    secondMonomer: BaseMonomer,
    firstMonomerAttachmentPoint: AttachmentPointName,
    secondMonomerAttachmentPoint: AttachmentPointName,
    bondType = MACROMOLECULES_BOND_TYPES.SINGLE,
  ) {
    const command = new Command();
    const editor = provideEditorInstance();

    const firstMonomer = polymerBond.firstMonomer;
    this.polymerBonds.delete(polymerBond.id);
    const operation = new PolymerBondFinishCreationOperation(
      (polymerBond?: PolymerBond) =>
        this.finishPolymerBondCreationModelChange(
          firstMonomer,
          secondMonomer,
          firstMonomerAttachmentPoint,
          secondMonomerAttachmentPoint,
          bondType,
          polymerBond,
        ),
      this.deletePolymerBondChangeModel.bind(this),
    );

    command.addOperation(operation);

    if (editor.mode.modeName === 'snake-layout-mode') {
      command.merge(this.recalculateCanvasMatrix());
    }

    command.merge(this.recalculateAntisenseChains());

    return command;
  }

  public createPolymerBond(
    firstMonomer: BaseMonomer,
    secondMonomer: BaseMonomer,
    firstMonomerAttachmentPoint: AttachmentPointName,
    secondMonomerAttachmentPoint: AttachmentPointName,
    bondType = MACROMOLECULES_BOND_TYPES.SINGLE,
  ) {
    const command = new Command();

    const operation = new PolymerBondFinishCreationOperation(
      (polymerBond?: PolymerBond) =>
        this.finishPolymerBondCreationModelChange(
          firstMonomer,
          secondMonomer,
          firstMonomerAttachmentPoint,
          secondMonomerAttachmentPoint,
          bondType,
          polymerBond,
        ),
      this.deletePolymerBondChangeModel.bind(this),
    );

    command.addOperation(operation);

    return command;
  }

  public intendToStartBondCreation(monomer: BaseMonomer) {
    const command = new Command();
    monomer.turnOnHover();
    monomer.turnOnAttachmentPointsVisibility();

    const operation = new MonomerHoverOperation(monomer, true);

    command.addOperation(operation);

    return command;
  }

  public intendToStartAttachmenPointBondCreation(
    monomer: BaseMonomer,
    attachmentPointName: AttachmentPointName,
  ) {
    const command = new Command();
    monomer.turnOnHover();
    monomer.turnOnAttachmentPointsVisibility();

    const operation = new AttachmentPointHoverOperation(
      monomer,
      attachmentPointName,
    );

    command.addOperation(operation);

    return command;
  }

  public intendToFinishBondCreation(
    monomer: BaseMonomer,
    bond: PolymerBond,
    shouldCalculateBonds: boolean,
  ) {
    const command = new Command();
    monomer.turnOnHover();
    monomer.turnOnAttachmentPointsVisibility();
    if (shouldCalculateBonds) {
      bond.firstMonomer.removePotentialBonds();
      monomer.removePotentialBonds();
      const firstMonomerValidSourcePoint =
        bond.firstMonomer.getValidSourcePoint(monomer);
      const secondMonomerValidTargetPoint = monomer.getValidTargetPoint(
        bond.firstMonomer,
      );
      bond.firstMonomer.setPotentialBond(firstMonomerValidSourcePoint, bond);
      monomer.setPotentialBond(secondMonomerValidTargetPoint, bond);
    }
    const connectFirstMonomerOperation = new MonomerHoverOperation(
      bond.firstMonomer,
      true,
    );
    const connectSecondMonomerOperation = new MonomerHoverOperation(
      monomer,
      true,
    );
    command.addOperation(connectFirstMonomerOperation);
    command.addOperation(connectSecondMonomerOperation);
    return command;
  }

  public intendToFinishAttachmenPointBondCreation(
    monomer: BaseMonomer,
    bond: PolymerBond,
    attachmentPointName: AttachmentPointName,
    shouldCalculateBonds: boolean,
  ) {
    const command = new Command();
    monomer.turnOnHover();
    monomer.turnOnAttachmentPointsVisibility();

    if (monomer.isAttachmentPointUsed(attachmentPointName)) {
      const operation = new MonomerHoverOperation(monomer, true);
      command.addOperation(operation);
      return command;
    }
    if (attachmentPointName) {
      monomer.setPotentialSecondAttachmentPoint(attachmentPointName);
      monomer.setPotentialBond(attachmentPointName, bond);
    }

    if (shouldCalculateBonds) {
      bond.firstMonomer.removePotentialBonds();
      monomer.removePotentialBonds();
      const firstMonomerValidSourcePoint =
        bond.firstMonomer.getValidSourcePoint(monomer);
      const secondMonomerValidTargetPoint = monomer.getValidTargetPoint(
        bond.firstMonomer,
      );
      bond.firstMonomer.setPotentialBond(firstMonomerValidSourcePoint, bond);
      monomer.setPotentialBond(secondMonomerValidTargetPoint, bond);
    }
    const connectFirstMonomerOperation = new MonomerHoverOperation(
      bond.firstMonomer,
      true,
    );
    const connectSecondMonomerOperation = new AttachmentPointHoverOperation(
      monomer,
      attachmentPointName,
    );
    command.addOperation(connectFirstMonomerOperation);
    command.addOperation(connectSecondMonomerOperation);
    return command;
  }

  public cancelIntentionToFinishBondCreation(
    monomer: BaseMonomer,
    polymerBond?: PolymerBond,
  ) {
    const command = new Command();
    monomer.turnOffHover();
    monomer.turnOffAttachmentPointsVisibility();
    monomer.setPotentialSecondAttachmentPoint(null);
    monomer.removePotentialBonds();
    const operation = new MonomerHoverOperation(monomer, true);
    command.addOperation(operation);

    // If the initial AP has been chosen automatically, it needs to be removed
    if (
      polymerBond &&
      !polymerBond.firstMonomer.chosenFirstAttachmentPointForBond
    ) {
      polymerBond.firstMonomer.removePotentialBonds();
      const operation = new MonomerHoverOperation(
        polymerBond.firstMonomer,
        true,
      );
      command.addOperation(operation);
    }

    return command;
  }

  public intendToSelectDrawingEntity(drawingEntity: DrawingEntity) {
    const command = new Command();

    drawingEntity.turnOnHover();

    const operation = new DrawingEntityHoverOperation(drawingEntity);

    command.addOperation(operation);

    return command;
  }

  public intendToSelectAllConnectedDrawingEntities(startEntity: DrawingEntity) {
    const command = new Command();
    this.visitAllConnectedEntities(startEntity, (drawingEntity) => {
      drawingEntity.turnOnHover();

      const operation = new DrawingEntityHoverOperation(drawingEntity);

      command.addOperation(operation);
    });

    return command;
  }

  public cancelIntentionToSelectDrawingEntity(drawingEntity: DrawingEntity) {
    const command = new Command();

    drawingEntity.turnOffHover();

    const operation = new DrawingEntityHoverOperation(drawingEntity);

    command.addOperation(operation);

    return command;
  }

  public cancelIntentionToSelectAllConnectedDrawingEntities(
    startEntity: DrawingEntity,
  ) {
    const command = new Command();

    this.visitAllConnectedEntities(startEntity, (drawingEntity) => {
      drawingEntity.turnOffHover();

      const operation = new DrawingEntityHoverOperation(drawingEntity);

      command.addOperation(operation);
    });

    return command;
  }

  public showPolymerBondInformation(polymerBond: PolymerBond) {
    const command = new Command();

    polymerBond.turnOnHover();
    polymerBond.firstMonomer.turnOnHover();

    assert(polymerBond.secondMonomer);

    polymerBond.secondMonomer.turnOnHover();

    if (!(polymerBond instanceof HydrogenBond)) {
      polymerBond.firstMonomer.turnOnAttachmentPointsVisibility();
      polymerBond.secondMonomer.turnOnAttachmentPointsVisibility();
    }

    const operation = new PolymerBondShowInfoOperation(polymerBond);

    command.addOperation(operation);

    return command;
  }

  public hidePolymerBondInformation(polymerBond: PolymerBond) {
    const command = new Command();

    polymerBond.turnOffHover();
    polymerBond.firstMonomer.turnOffHover();
    polymerBond.firstMonomer.turnOffAttachmentPointsVisibility();

    assert(polymerBond.secondMonomer);

    polymerBond.secondMonomer.turnOffHover();
    polymerBond.secondMonomer.turnOffAttachmentPointsVisibility();

    const operation = new PolymerBondShowInfoOperation(polymerBond);

    command.addOperation(operation);

    return command;
  }

  public hideAllMonomersHoverAndAttachmentPoints() {
    const command = new Command();

    this.monomers.forEach((monomer) => {
      monomer.turnOffHover();
      monomer.turnOffAttachmentPointsVisibility();

      const operation = new MonomerHoverOperation(monomer, true);

      command.addOperation(operation);
    });

    return command;
  }

  public addRnaPresetFromNode = (
    node: Nucleotide | Nucleoside | LinkerSequenceNode,
    connections?: IKetTemplateConnection[],
  ) => {
    // TODO: Consider combining it with the method below to avoid code duplication
    const command = new Command();
    const sugarMonomer = node.monomers.find(
      (monomer) => monomer instanceof Sugar,
    ) as Sugar | AmbiguousMonomer;
    const phosphateMonomer = node.monomers.find(
      (monomer) => monomer instanceof Phosphate,
    ) as Phosphate | AmbiguousMonomer;
    const rnaBaseMonomer = node.monomers.find((monomer) =>
      isRnaBaseOrAmbiguousRnaBase(monomer),
    ) as RNABase | AmbiguousMonomer;
    const monomers = [rnaBaseMonomer, sugarMonomer, phosphateMonomer].filter(
      (monomer) => monomer !== undefined,
    ) as BaseMonomer[];

    monomers.forEach((monomer, monomerIndex) => {
      const monomerAddOperation =
        monomer instanceof AmbiguousMonomer
          ? new MonomerAddOperation(
              this.addAmbiguousMonomerChangeModel.bind(
                this,
                monomer.variantMonomerItem,
                monomer.position,
                monomer,
              ),
              this.deleteMonomerChangeModel.bind(this),
            )
          : new MonomerAddOperation(
              this.addMonomerChangeModel.bind(
                this,
                monomer.monomerItem,
                monomer.position,
                monomer,
              ),
              this.deleteMonomerChangeModel.bind(this),
            );

      command.addOperation(monomerAddOperation);
      if (monomerIndex === 0) {
        return;
      }

      const previousMonomer = monomers[monomerIndex - 1];
      const connectionTemplate = this.findGroupTemplateConnection(
        connections || [],
        previousMonomer.monomerItem,
        monomer.monomerItem,
      );
      let attPointStart;
      let attPointEnd;
      if (connectionTemplate) {
        const isEndpoint1 =
          connectionTemplate.endpoint1.templateId ===
          getMonomerTemplateReferenceFromMonomerItem(
            previousMonomer.monomerItem,
          );
        attPointStart = isEndpoint1
          ? connectionTemplate.endpoint1.attachmentPointId
          : connectionTemplate.endpoint2.attachmentPointId;
        attPointEnd = isEndpoint1
          ? connectionTemplate.endpoint2.attachmentPointId
          : connectionTemplate.endpoint1.attachmentPointId;
      } else {
        attPointStart = previousMonomer.getValidSourcePoint(monomer);
        attPointEnd = monomer.getValidSourcePoint(previousMonomer);
      }

      assert(attPointStart);
      assert(attPointEnd);

      const operation = new PolymerBondFinishCreationOperation(
        (polymerBond?: PolymerBond) =>
          this.finishPolymerBondCreationModelChange(
            previousMonomer,
            monomer,
            attPointStart,
            attPointEnd,
            MACROMOLECULES_BOND_TYPES.SINGLE,
            polymerBond,
          ),
        this.deletePolymerBondChangeModel.bind(this),
      );
      command.addOperation(operation);
    });

    return command;
  };

  private findGroupTemplateConnection(
    connections: IKetTemplateConnection[],
    monomer1: MonomerItemType,
    monomer2?: MonomerItemType,
  ) {
    return (
      monomer2 &&
      connections?.find((connection) => {
        return (
          (connection.endpoint1.templateId ===
            getMonomerTemplateReferenceFromMonomerItem(monomer1) &&
            connection.endpoint2.templateId ===
              getMonomerTemplateReferenceFromMonomerItem(monomer2)) ||
          (connection.endpoint2.templateId ===
            getMonomerTemplateReferenceFromMonomerItem(monomer1) &&
            connection.endpoint1.templateId ===
              getMonomerTemplateReferenceFromMonomerItem(monomer2))
        );
      })
    );
  }

  public addRnaPreset({
    sugar,
    sugarPosition: _sugarPosition,
    phosphate,
    phosphatePosition: _phosphatePosition,
    rnaBase,
    rnaBasePosition: _rnaBasePosition,
    connections,
  }: RnaPresetAdditionParams) {
    const sugarPhosphateConnectionTemplate = this.findGroupTemplateConnection(
      connections || [],
      sugar,
      phosphate,
    );
    const isFivePrimePhosphate =
      sugarPhosphateConnectionTemplate?.endpoint1.templateId ===
      getMonomerTemplateReferenceFromMonomerItem(sugar)
        ? sugarPhosphateConnectionTemplate?.endpoint1.attachmentPointId ===
          AttachmentPointName.R1
        : sugarPhosphateConnectionTemplate?.endpoint2.attachmentPointId ===
          AttachmentPointName.R1;

    const sugarPosition =
      isFivePrimePhosphate && _phosphatePosition
        ? _phosphatePosition
        : _sugarPosition;
    const phosphatePosition = isFivePrimePhosphate
      ? _sugarPosition
      : _phosphatePosition;
    const rnaBasePosition =
      isFivePrimePhosphate && sugarPosition && _rnaBasePosition
        ? new Vec2(sugarPosition.x, _rnaBasePosition.y)
        : _rnaBasePosition;

    const command = new Command();
    const monomersToAdd: Array<[MonomerItemType, Vec2]> = [];
    if (rnaBase && rnaBasePosition) {
      monomersToAdd.push([rnaBase, rnaBasePosition]);
    }
    monomersToAdd.push([sugar, sugarPosition]);
    if (phosphate && phosphatePosition) {
      monomersToAdd.push([phosphate, phosphatePosition]);
    }

    const monomers: BaseMonomer[] = [];

    monomersToAdd.forEach(([monomerItem, monomerPosition], monomerIndex) => {
      const monomerAddOperation = new MonomerAddOperation(
        this.addMonomerChangeModel.bind(this, monomerItem, monomerPosition),
        this.deleteMonomerChangeModel.bind(this),
      );
      const monomer = monomerAddOperation.monomer;
      monomers.push(monomer);
      command.addOperation(monomerAddOperation);
      if (monomerIndex === 0) {
        return;
      }

      const previousMonomer = monomers[monomerIndex - 1];
      const connectionTemplate = this.findGroupTemplateConnection(
        connections || [],
        previousMonomer.monomerItem,
        monomer.monomerItem,
      );
      // requirements are: use connectionTemplate if exist. If no then Base(R1)-(R3)Sugar(R2)-(R1)Phosphate
      let attPointStart;
      let attPointEnd;
      if (connectionTemplate) {
        const isEndpoint1 =
          connectionTemplate.endpoint1.templateId ===
          getMonomerTemplateReferenceFromMonomerItem(
            previousMonomer.monomerItem,
          );
        attPointStart = isEndpoint1
          ? connectionTemplate.endpoint1.attachmentPointId
          : connectionTemplate.endpoint2.attachmentPointId;
        attPointEnd = isEndpoint1
          ? connectionTemplate.endpoint2.attachmentPointId
          : connectionTemplate.endpoint1.attachmentPointId;
      } else {
        attPointStart = previousMonomer.getValidSourcePoint(monomer);
        attPointEnd = monomer.getValidSourcePoint(previousMonomer);
      }

      assert(attPointStart);
      assert(attPointEnd);

      const operation = new PolymerBondFinishCreationOperation(
        (polymerBond?: PolymerBond) =>
          this.finishPolymerBondCreationModelChange(
            previousMonomer,
            monomer,
            attPointStart,
            attPointEnd,
            MACROMOLECULES_BOND_TYPES.SINGLE,
            polymerBond,
          ),
        this.deletePolymerBondChangeModel.bind(this),
      );
      command.addOperation(operation);
    });

    return { command, monomers };
  }

  public rearrangeChainModelChange(monomer: BaseMonomer, newPosition: Vec2) {
    if (isMonomerSgroupWithAttachmentPoints(monomer)) {
      const offset = newPosition.sub(monomer.position);

      this.moveChemAtomsPoint(monomer, offset);
    }

    monomer.moveAbsolute(newPosition);

    return monomer;
  }

  private addRnaOperations(
    command: Command,
    oldMonomerPosition: Vec2 | undefined,
    newPosition: Vec2 | undefined,
    monomer?: BaseMonomer,
  ) {
    if (!monomer || !oldMonomerPosition || !newPosition) {
      return;
    }
    const operation = new MonomerMoveOperation(
      this.rearrangeChainModelChange.bind(
        this,
        monomer,
        Coordinates.canvasToModel(newPosition),
      ),
      this.rearrangeChainModelChange.bind(this, monomer, oldMonomerPosition),
    );
    command.addOperation(operation);
  }

  private recalculateCanvasMatrixModelChange(
    snakeLayoutMatrix?: Matrix<Cell>,
    _chainsCollection?: ChainsCollection,
  ) {
    if (!snakeLayoutMatrix || snakeLayoutMatrix.height === 0) {
      return;
    }

    const chainsCollection =
      _chainsCollection ||
      ChainsCollection.fromMonomers([...this.monomers.values()]);

    if (!_chainsCollection) {
      chainsCollection.rearrange();
    }

    this.canvasMatrix = new CanvasMatrix(chainsCollection, {
      initialMatrix: snakeLayoutMatrix,
    });

    return this.redrawBonds();
  }

  public recalculateCanvasMatrix(
    chainsCollection?: ChainsCollection,
    previousSnakeLayoutMatrix?: Matrix<Cell>,
  ) {
    const command = new Command();

    command.addOperation(
      new RecalculateCanvasMatrixOperation(
        this.recalculateCanvasMatrixModelChange.bind(
          this,
          this.snakeLayoutMatrix,
          chainsCollection,
        ),
        this.recalculateCanvasMatrixModelChange.bind(
          this,
          previousSnakeLayoutMatrix,
          chainsCollection,
        ),
      ),
    );

    return command;
  }

  private calculateSnakeLayoutMatrix(chainsCollection: ChainsCollection) {
    const snakeLayoutMatrix = new Matrix<Cell>();
    const monomersGroupedByY = new Map<number, Map<number, BaseMonomer>>();
    const monomerToNode = chainsCollection.monomerToNode;

    this.monomers.forEach((monomer) => {
      const x = Number(monomer.position.x.toFixed());
      const y = Number(monomer.position.y.toFixed());

      if (!monomersGroupedByY.has(y)) {
        monomersGroupedByY.set(y, new Map<number, BaseMonomer>());
      }

      const monomersGroupedByX = monomersGroupedByY.get(y);

      monomersGroupedByX?.set(x, monomer);
    });

    const sortedGroupedMonomers = [...monomersGroupedByY.entries()].map(
      ([y, groupedByX]) => {
        const groupedByYArray: [number, [number, BaseMonomer][]] = [
          y,
          [...groupedByX.entries()],
        ];

        return groupedByYArray;
      },
    );
    sortedGroupedMonomers.sort((a, b) => a[0] - b[0]);

    sortedGroupedMonomers.forEach(([y, groupedByY], index) => {
      groupedByY.sort((a, b) => Number(a[0]) - Number(b[0]));
      sortedGroupedMonomers[index] = [y, groupedByY];
    });

    const monomerXToIndexInMatrix: Record<number, number> = {};

    const allXPositions = new Set<number>();
    sortedGroupedMonomers.forEach(([, groupedByX]) => {
      groupedByX.forEach(([x]) => {
        allXPositions.add(x);
      });
    });

    const sortedXPositions = [...allXPositions].sort((a, b) => a - b);
    sortedXPositions.forEach((x, index) => {
      monomerXToIndexInMatrix[x] = index;
    });

    sortedGroupedMonomers.forEach(([, groupedByX], indexY) => {
      groupedByX.forEach(([x, monomer]) => {
        snakeLayoutMatrix.set(
          Number(indexY),
          Number(monomerXToIndexInMatrix[x]),
          new Cell(
            monomerToNode.get(monomer),
            [],
            Number(indexY),
            Number(monomerXToIndexInMatrix[x]),
            monomer,
          ),
        );
      });
    });

    return snakeLayoutMatrix;
  }

  private rearrangeSingleMonomerSnakeLayoutNode(
    snakeLayoutNode: SingleMonomerSnakeLayoutNode,
    newPosition: Vec2,
    rearrangedMonomersSet: Set<number>,
    shouldRepositionMonomers = true,
  ) {
    const command = new Command();

    if (shouldRepositionMonomers) {
      this.addRnaOperations(
        command,
        snakeLayoutNode.monomer.position,
        newPosition,
        snakeLayoutNode.monomer,
      );
    }

    rearrangedMonomersSet.add(snakeLayoutNode.monomer?.id);

    return command;
  }

  private rearrangeSugarWithBaseSnakeLayoutNode(
    snakeLayoutNode: SugarWithBaseSnakeLayoutNode,
    newSugarPosition: Vec2,
    rearrangedMonomersSet: Set<number>,
    shouldRepositionMonomers = true,
    isAntisense = false,
  ) {
    const command = new Command();

    if (shouldRepositionMonomers) {
      this.addRnaOperations(
        command,
        snakeLayoutNode.sugar.position,
        newSugarPosition,
        snakeLayoutNode.sugar,
      );
      this.addRnaOperations(
        command,
        snakeLayoutNode.base?.position,
        new Vec2(
          newSugarPosition.x,
          newSugarPosition.y + (isAntisense ? -1 : 1) * SnakeLayoutCellWidth,
        ),
        snakeLayoutNode.base,
      );
    }

    rearrangedMonomersSet.add(snakeLayoutNode.sugar.id);
    rearrangedMonomersSet.add(snakeLayoutNode.base?.id);

    return command;
  }

  public applySnakeLayout(
    isSnakeMode: boolean,
    shouldRedrawBonds = true,
    shouldRepositionMonomers = true,
    shouldRecalculateOldAntisense = true,
    shouldRepositionMolecules = true,
  ) {
    if (this.monomers.size === 0) {
      return new Command();
    }

    const previousSnakeLayoutMatrix = this.snakeLayoutMatrix;
    const command = new Command();

    command.merge(
      this.recalculateAntisenseChains(shouldRecalculateOldAntisense),
    );

    // not only snake mode???
    if (isSnakeMode) {
      const editor = provideEditorInstance();
      const editorSettings = provideEditorSettings();
      const canvasWidth = editor.canvas.width.baseVal.value;
      const cellWidthInAngstroms =
        SnakeLayoutCellWidth / editorSettings.macroModeScale;

      const lineLengthFromSettings =
        SettingsManager.editorLineLength['snake-layout-mode'];
      const lineLengthFromCanvasWidth = Math.floor(
        (canvasWidth - SnakeLayoutCellWidth) / SnakeLayoutCellWidth,
      );

      if (lineLengthFromSettings === 0) {
        SettingsManager.editorLineLength = {
          'snake-layout-mode': lineLengthFromCanvasWidth,
        };
      }

      const rearrangedMonomersSet: Set<number> = new Set();
      let lastPosition = new Vec2({
        x: MONOMER_START_X_POSITION,
        y: MONOMER_START_Y_POSITION,
      });

      const chainsCollection = ChainsCollection.fromMonomers([
        ...this.monomers.values(),
      ]);
      chainsCollection.rearrange();

      const snakeLayoutModel = new SnakeLayoutModel(
        chainsCollection,
        this,
        shouldRepositionMolecules,
      );
      let hasAntisenseInRow = false;
      let hasRnaInRow = false;
      let previousSenseNode: ISnakeLayoutMonomersNode | undefined;
      let previousAntisenseNode: ISnakeLayoutMonomersNode | undefined;
      let newSenseNodePosition = lastPosition;

      snakeLayoutModel.forEachChain((chain) => {
        chain.forEachRow((row) => {
          const firstNodeInRow = row.snakeLayoutModelItems[0];

          if (
            hasAntisenseInRow &&
            isTwoStrandedSnakeLayoutNode(firstNodeInRow)
          ) {
            const r1BondToPreviousMonomer =
              firstNodeInRow.senseNode?.monomers[0].attachmentPointsToBonds.R1;

            if (r1BondToPreviousMonomer instanceof PolymerBond) {
              r1BondToPreviousMonomer.hasAntisenseInRow = true;
            }

            const r2BondFromPreviousSenseNode =
              previousSenseNode?.monomers[0].attachmentPointsToBonds.R2;
            const r1BondFromPreviousAntisenseNode =
              previousAntisenseNode?.monomers[0].attachmentPointsToBonds.R1;
            if (r2BondFromPreviousSenseNode instanceof PolymerBond) {
              r2BondFromPreviousSenseNode.nextRowPositionX =
                newSenseNodePosition.x;
            }
            if (r1BondFromPreviousAntisenseNode instanceof PolymerBond) {
              r1BondFromPreviousAntisenseNode.nextRowPositionX =
                newSenseNodePosition.x;
            }
          }

          hasAntisenseInRow = false;
          hasRnaInRow = false;

          const maxMoleculeHeight = row.snakeLayoutModelItems.reduce(
            (maxHeight, node) =>
              node instanceof MoleculeSnakeLayoutNode
                ? Math.max(maxHeight, getStructureBbox(node.molecule).height)
                : maxHeight,
            0,
          );

          row.snakeLayoutModelItems.forEach((twoStrandedSnakeLayoutNode) => {
            if (twoStrandedSnakeLayoutNode instanceof MoleculeSnakeLayoutNode) {
              const moleculeBbox = getStructureBbox(
                twoStrandedSnakeLayoutNode.molecule,
              );
              const offset = Vec2.diff(
                Coordinates.canvasToModel(newSenseNodePosition),
                new Vec2(
                  moleculeBbox.left + cellWidthInAngstroms / 4,
                  moleculeBbox.top +
                    cellWidthInAngstroms / 4 -
                    (maxMoleculeHeight - moleculeBbox.height) / 2,
                ),
              );

              twoStrandedSnakeLayoutNode.molecule.forEach((atom) => {
                command.merge(
                  this.createDrawingEntityMovingCommand(atom, offset),
                );
              });
            } else if (
              isTwoStrandedSnakeLayoutNode(twoStrandedSnakeLayoutNode)
            ) {
              const senseNode = twoStrandedSnakeLayoutNode.senseNode;
              const antisenseNode = twoStrandedSnakeLayoutNode.antisenseNode;

              if (senseNode) {
                if (senseNode instanceof SugarWithBaseSnakeLayoutNode) {
                  command.merge(
                    this.rearrangeSugarWithBaseSnakeLayoutNode(
                      senseNode,
                      newSenseNodePosition,
                      rearrangedMonomersSet,
                      shouldRepositionMonomers,
                    ),
                  );
                  hasRnaInRow = true;
                } else if (senseNode instanceof SingleMonomerSnakeLayoutNode) {
                  command.merge(
                    this.rearrangeSingleMonomerSnakeLayoutNode(
                      senseNode,
                      newSenseNodePosition,
                      rearrangedMonomersSet,
                      shouldRepositionMonomers,
                    ),
                  );
                }
              }

              if (antisenseNode) {
                if (antisenseNode instanceof SugarWithBaseSnakeLayoutNode) {
                  command.merge(
                    this.rearrangeSugarWithBaseSnakeLayoutNode(
                      antisenseNode,
                      new Vec2(
                        newSenseNodePosition.x,
                        newSenseNodePosition.y + SnakeLayoutCellWidth * 3,
                      ),
                      rearrangedMonomersSet,
                      shouldRepositionMonomers,
                      true,
                    ),
                  );
                  hasRnaInRow = true;
                } else if (
                  antisenseNode instanceof SingleMonomerSnakeLayoutNode
                ) {
                  command.merge(
                    this.rearrangeSingleMonomerSnakeLayoutNode(
                      antisenseNode,
                      new Vec2(
                        newSenseNodePosition.x,
                        newSenseNodePosition.y + SnakeLayoutCellWidth * 3,
                      ),
                      rearrangedMonomersSet,
                      shouldRepositionMonomers,
                    ),
                  );
                }

                hasAntisenseInRow = true;
              }

              previousSenseNode = senseNode || previousSenseNode;
              previousAntisenseNode = antisenseNode || previousAntisenseNode;
            }

            lastPosition = newSenseNodePosition;
            newSenseNodePosition = new Vec2(
              lastPosition.x + SnakeLayoutCellWidth,
              lastPosition.y,
            );
          });

          newSenseNodePosition = new Vec2(
            MONOMER_START_X_POSITION,
            lastPosition.y +
              (hasRnaInRow || hasAntisenseInRow // hasAntisenseInPreviousRow used here because currently antisense y reserves space for RNA
                ? VERTICAL_OFFSET_FROM_ROW_WITH_RNA
                : VERTICAL_DISTANCE_FROM_ROW_WITHOUT_RNA) +
              (hasAntisenseInRow ? SNAKE_LAYOUT_Y_OFFSET_BETWEEN_CHAINS : 0),
          );
        });
      });

      const snakeLayoutMatrix =
        this.calculateSnakeLayoutMatrix(chainsCollection);
      this.snakeLayoutMatrix = snakeLayoutMatrix;

      command.merge(
        this.recalculateCanvasMatrix(
          chainsCollection,
          previousSnakeLayoutMatrix,
        ),
      );
    }

    if (shouldRedrawBonds) {
      command.merge(this.redrawBonds());
    }

    return command;
  }

  private redrawBondsModelChange(
    bond: PolymerBond | MonomerToAtomBond | Bond,
    startPosition?: Vec2,
    endPosition?: Vec2,
  ) {
    if (bond instanceof MonomerToAtomBond) {
      bond.moveToLinkedEntities();

      return bond;
    }

    if (startPosition && endPosition) {
      bond.moveBondStartAbsolute(startPosition.x, startPosition.y);
      bond.moveBondEndAbsolute(endPosition.x, endPosition.y);
    } else {
      bond.moveToLinkedEntities();
    }

    return bond;
  }

  public redrawBonds() {
    const command = new Command();

    [
      ...this.polymerBonds.values(),
      ...this.monomerToAtomBonds.values(),
      ...this.bonds.values(),
    ].forEach((polymerBond) => {
      command.merge(
        this.createDrawingEntityRedrawCommand(
          this.redrawBondsModelChange.bind(this, polymerBond),
          this.redrawBondsModelChange.bind(
            this,
            polymerBond,
            polymerBond.startPosition,
            polymerBond.endPosition,
          ),
        ),
      );
    });

    return command;
  }

  public isNucleosideAndPhosphateConnectedAsNucleotide(
    nucleoside: Nucleoside,
    phosphate: Phosphate,
  ) {
    if (
      !(nucleoside instanceof Nucleoside) ||
      !(phosphate instanceof Phosphate)
    )
      return false;

    const r2Bond = nucleoside.sugar.attachmentPointsToBonds.R2;

    return (
      !(r2Bond instanceof MonomerToAtomBond) &&
      r2Bond?.secondMonomer === phosphate
    );
  }

  public setMicromoleculesHiddenEntities(struct: Struct) {
    this.clearMicromoleculesHiddenEntities();
    struct.mergeInto(this.micromoleculesHiddenEntities);
    this.micromoleculesHiddenEntities.atoms = new Pool();
    this.micromoleculesHiddenEntities.bonds = new Pool();
    this.micromoleculesHiddenEntities.halfBonds = new Pool();
    this.micromoleculesHiddenEntities.sgroups = new Pool();
    this.micromoleculesHiddenEntities.functionalGroups = new Pool();
    this.micromoleculesHiddenEntities.sGroupForest = new SGroupForest();
    this.micromoleculesHiddenEntities.frags = new Pool();
    this.micromoleculesHiddenEntities.rxnArrows = new Pool();
    this.micromoleculesHiddenEntities.rxnPluses = new Pool();
    this.micromoleculesHiddenEntities.multitailArrows = new Pool();
    this.micromoleculesHiddenEntities.simpleObjects = new Pool();
    this.micromoleculesHiddenEntities.images = new Pool();
    this.micromoleculesHiddenEntities.texts = new Pool();
    // R-group definitions and attachment points now have their own macro
    // drawing entities (RGroupDrawingEntity / RGroupAttachmentPointDrawingEntity)
    // and are rebuilt on the way back to micro mode from there (see
    // MacromoleculesConverter's rgroups/rgroupAttachmentPoints handling).
    // Keeping them here too would double them up: each Chem-wrapper
    // monomer's own struct fragment already carries its own slice of these
    // pools, and convertDrawingEntitiesToStruct merges every monomer's
    // fragment plus this hidden-entities snapshot into the same struct.
    this.micromoleculesHiddenEntities.rgroups = new Pool();
    this.micromoleculesHiddenEntities.rgroupAttachmentPoints = new Pool();
  }

  public clearMicromoleculesHiddenEntities() {
    this.micromoleculesHiddenEntities = new Struct();
  }

  public mergeInto(targetDrawingEntitiesManager: DrawingEntitiesManager) {
    const command = new Command();
    const monomerToNewMonomer = new Map<BaseMonomer, BaseMonomer>();
    const atomToNewAtom = new Map<Atom, Atom>();
    const mergedDrawingEntities = new DrawingEntitiesManager();
    const editor = provideEditorInstance();
    const viewModel = editor.viewModel;

    this.monomers.forEach((monomer) => {
      const monomerAddCommand =
        monomer instanceof AmbiguousMonomer
          ? targetDrawingEntitiesManager.addAmbiguousMonomer(
              {
                ...monomer.variantMonomerItem,
                seqId: monomer.monomerItem.seqId,
              },
              monomer.position,
            )
          : targetDrawingEntitiesManager.addMonomer(
              monomer.monomerItem,
              monomer.position,
            );

      command.merge(monomerAddCommand);

      const addedMonomer = monomerAddCommand.operations[0]
        .monomer as BaseMonomer;

      mergedDrawingEntities.monomers.set(addedMonomer.id, addedMonomer);

      monomerToNewMonomer.set(
        monomer,
        monomerAddCommand.operations[0].monomer as BaseMonomer,
      );
    });

    this.polymerBonds.forEach((polymerBond) => {
      assert(polymerBond.secondMonomer);
      const polymerBondCreateCommand =
        targetDrawingEntitiesManager.createPolymerBond(
          monomerToNewMonomer.get(polymerBond.firstMonomer) as BaseMonomer,
          monomerToNewMonomer.get(polymerBond.secondMonomer) as BaseMonomer,
          polymerBond.firstMonomer.getAttachmentPointByBond(
            polymerBond,
          ) as AttachmentPointName,
          polymerBond.secondMonomer.getAttachmentPointByBond(
            polymerBond,
          ) as AttachmentPointName,
          polymerBond instanceof HydrogenBond
            ? MACROMOLECULES_BOND_TYPES.HYDROGEN
            : MACROMOLECULES_BOND_TYPES.SINGLE,
        );
      command.merge(polymerBondCreateCommand);

      const addedPolymerBond = polymerBondCreateCommand.operations[0]
        .polymerBond as PolymerBond;

      mergedDrawingEntities.polymerBonds.set(
        addedPolymerBond.id,
        addedPolymerBond,
      );
    });

    this.atoms.forEach((atom) => {
      const atomAddCommand = targetDrawingEntitiesManager.addAtom(
        atom.position,
        monomerToNewMonomer.get(atom.monomer) as BaseMonomer,
        atom.atomIdInMicroMode,
        atom.label,
        atom.properties,
      );
      const addedAtom = atomAddCommand.operations[0].atom as Atom;

      command.merge(atomAddCommand);
      mergedDrawingEntities.atoms.set(addedAtom.id, addedAtom);
      atomToNewAtom.set(atom, addedAtom);
    });

    this.bonds.forEach((bond) => {
      const newFirstAtom = atomToNewAtom.get(bond.firstAtom);
      const newSecondAtom = atomToNewAtom.get(bond.secondAtom);

      if (!newFirstAtom || !newSecondAtom) {
        return;
      }

      const bondAddCommand = targetDrawingEntitiesManager.addBond(
        newFirstAtom,
        newSecondAtom,
        bond.type,
        bond.stereo,
        bond.bondIdInMicroMode,
        bond.cip,
      );
      const addedBond = bondAddCommand.operations[0].bond as Bond;

      command.merge(bondAddCommand);
      mergedDrawingEntities.bonds.set(addedBond.id, addedBond);
    });

    viewModel.initialize([...targetDrawingEntitiesManager.bonds.values()]);

    this.monomerToAtomBonds.forEach((monomerToAtomBond) => {
      const bondAddCommand = targetDrawingEntitiesManager.addMonomerToAtomBond(
        monomerToNewMonomer.get(monomerToAtomBond.monomer) as BaseMonomer,
        atomToNewAtom.get(monomerToAtomBond.atom) as Atom,
        monomerToAtomBond.monomer.getAttachmentPointByBond(
          monomerToAtomBond,
        ) as AttachmentPointName,
      );

      const addedBond = bondAddCommand.operations[0]
        .monomerToAtomBond as MonomerToAtomBond;

      command.merge(bondAddCommand);
      mergedDrawingEntities.monomerToAtomBonds.set(addedBond.id, addedBond);
    });

    this.sgroups.forEach((sgroup) => {
      const monomer = monomerToNewMonomer.get(sgroup.monomer);

      if (!monomer) {
        return;
      }

      const sgroupAddCommand = targetDrawingEntitiesManager.addSGroup(
        sgroup.sgroup,
        monomer,
        sgroup.sgroupIdInMicroMode,
      );
      const addedSGroup = sgroupAddCommand.operations[0]?.sgroupDrawingEntity;

      if (!addedSGroup) {
        return;
      }

      command.merge(sgroupAddCommand);
      mergedDrawingEntities.sgroups.set(addedSGroup.id, addedSGroup);
    });

    this.rxnArrows.forEach((rxnArrow) => {
      const rxnArrowAddCommand = targetDrawingEntitiesManager.addRxnArrow(
        rxnArrow.type,
        rxnArrow.startEndPosition,
        rxnArrow.height,
        rxnArrow.initiallySelected,
        rxnArrow.arrowId,
      );

      const addedRxnArrow = rxnArrowAddCommand.operations[0]
        .rxnArrow as RxnArrow;

      command.merge(rxnArrowAddCommand);
      mergedDrawingEntities.rxnArrows.set(addedRxnArrow.id, addedRxnArrow);
    });

    this.multitailArrows.forEach((multitailArrow) => {
      const arrowAddCommand = targetDrawingEntitiesManager.addMultitailArrow(
        multitailArrow.toKetNode(),
        multitailArrow.arrowId,
      );

      const addedArrow = arrowAddCommand.operations[0]
        .multitailArrow as MultitailArrow;

      command.merge(arrowAddCommand);
      mergedDrawingEntities.multitailArrows.set(addedArrow.id, addedArrow);
    });

    this.rxnPluses.forEach((rxnPlus) => {
      const plusAddCommand = targetDrawingEntitiesManager.addRxnPlus(
        rxnPlus.position,
      );

      const addedPlus = plusAddCommand.operations[0].rxnPlus as RxnPlus;

      command.merge(plusAddCommand);
      mergedDrawingEntities.rxnPluses.set(addedPlus.id, addedPlus);
    });

    this.simpleObjects.forEach((simpleObject) => {
      const simpleObjectAddCommand =
        targetDrawingEntitiesManager.addSimpleObject(
          simpleObject.mode,
          simpleObject.pos,
          simpleObject.initiallySelected,
        );
      const addedSimpleObject = simpleObjectAddCommand.operations[0]
        .simpleObject as SimpleObject;

      command.merge(simpleObjectAddCommand);
      mergedDrawingEntities.simpleObjects.set(
        addedSimpleObject.id,
        addedSimpleObject,
      );
    });

    this.images.forEach((image) => {
      const imageAddCommand = targetDrawingEntitiesManager.addImage(
        image.bitmap,
        image.pos,
        image.initiallySelected,
      );
      const addedImage = imageAddCommand.operations[0].image as Image;

      command.merge(imageAddCommand);
      mergedDrawingEntities.images.set(addedImage.id, addedImage);
    });

    this.texts.forEach((text) => {
      const textAddCommand = targetDrawingEntitiesManager.addText(
        text.content,
        text.position,
        text.initiallySelected,
        text.pos,
      );
      const addedText = textAddCommand.operations[0].text as Text;

      command.merge(textAddCommand);
      mergedDrawingEntities.texts.set(addedText.id, addedText);
    });

    this.micromoleculesHiddenEntities.mergeInto(
      targetDrawingEntitiesManager.micromoleculesHiddenEntities,
    );

    // Merge stereo flags
    this.stereoFlags.forEach((stereoFlag) => {
      const newMonomer = monomerToNewMonomer.get(stereoFlag.relatedMonomer);
      if (!newMonomer) {
        return;
      }

      const stereoFlagAddCommand = targetDrawingEntitiesManager.addStereoFlag(
        stereoFlag.position,
        stereoFlag.flagType,
        newMonomer,
      );
      command.merge(stereoFlagAddCommand);

      const addedStereoFlag = (
        stereoFlagAddCommand.operations[0] as StereoFlagAddOperation
      ).stereoFlag;
      mergedDrawingEntities.stereoFlags.set(
        addedStereoFlag.id,
        addedStereoFlag,
      );
    });

    // Merge R-group definitions and attachment points, re-pointing each at
    // its remapped target-side member/attached atom(s). addRGroup already
    // merges into an existing same-numbered definition on the target
    // (paste-merge, see RGroupMergeOperation) rather than duplicating it.
    this.rgroups.forEach((rgroupDrawingEntity) => {
      const newMemberAtoms = rgroupDrawingEntity.memberAtoms
        .map((atom) => atomToNewAtom.get(atom))
        .filter((atom): atom is Atom => Boolean(atom));

      if (newMemberAtoms.length === 0) {
        return;
      }

      const rgroupAddCommand = targetDrawingEntitiesManager.addRGroup(
        rgroupDrawingEntity.rgroupNumber,
        rgroupDrawingEntity.getAttributes(),
        newMemberAtoms,
      );
      const addedRGroup = rgroupAddCommand.operations[0]?.rgroupDrawingEntity;

      if (!addedRGroup) {
        return;
      }

      command.merge(rgroupAddCommand);
      mergedDrawingEntities.rgroups.set(addedRGroup.id, addedRGroup);
    });

    this.rgroupAttachmentPoints.forEach(
      (rgroupAttachmentPointDrawingEntity) => {
        const newAtom = atomToNewAtom.get(
          rgroupAttachmentPointDrawingEntity.atom,
        );

        if (!newAtom) {
          return;
        }

        const rgroupAttachmentPointAddCommand =
          targetDrawingEntitiesManager.addRGroupAttachmentPoint(
            newAtom,
            rgroupAttachmentPointDrawingEntity.type,
          );
        const addedRGroupAttachmentPoint =
          rgroupAttachmentPointAddCommand.operations[0]
            ?.rgroupAttachmentPointDrawingEntity;

        if (!addedRGroupAttachmentPoint) {
          return;
        }

        command.merge(rgroupAttachmentPointAddCommand);
        mergedDrawingEntities.rgroupAttachmentPoints.set(
          addedRGroupAttachmentPoint.id,
          addedRGroupAttachmentPoint,
        );
      },
    );

    return { command, mergedDrawingEntities };
  }

  public filterSelection() {
    const filteredDrawingEntitiesManager = new DrawingEntitiesManager();

    this.selectedEntities.forEach(([, entity]) => {
      if (entity instanceof BaseMonomer) {
        filteredDrawingEntitiesManager.addMonomerChangeModel(
          entity.monomerItem,
          entity.position,
          entity,
        );
      } else if (entity instanceof Atom) {
        filteredDrawingEntitiesManager.addMonomerChangeModel(
          entity.monomer.monomerItem,
          entity.monomer.position,
          entity.monomer,
        );
      } else if (entity instanceof PolymerBond && entity.secondMonomer) {
        const firstAttachmentPoint =
          entity.firstMonomer.getAttachmentPointByBond(entity);
        const secondAttachmentPoint =
          entity.secondMonomer?.getAttachmentPointByBond(entity);
        if (
          firstAttachmentPoint &&
          secondAttachmentPoint &&
          entity.firstMonomer.selected &&
          entity.secondMonomer?.selected
        ) {
          filteredDrawingEntitiesManager.finishPolymerBondCreationModelChange(
            entity.firstMonomer,
            entity.secondMonomer,
            firstAttachmentPoint,
            secondAttachmentPoint,
            undefined,
            entity,
          );
        }
      } else if (entity instanceof HydrogenBond && entity.secondMonomer) {
        filteredDrawingEntitiesManager.finishPolymerBondCreationModelChange(
          entity.firstMonomer,
          entity.secondMonomer,
          AttachmentPointName.HYDROGEN,
          AttachmentPointName.HYDROGEN,
          MACROMOLECULES_BOND_TYPES.HYDROGEN,
          entity,
        );
      } else if (entity instanceof MonomerToAtomBond) {
        filteredDrawingEntitiesManager.addMonomerToAtomBondChangeModel(
          entity.monomer,
          entity.atom,
          entity.monomer.getAttachmentPointByBond(
            entity,
          ) as AttachmentPointName,
          entity,
        );
      } else if (entity instanceof Bond) {
        filteredDrawingEntitiesManager.addBondChangeModel(
          entity.firstAtom,
          entity.secondAtom,
          entity.type,
          entity.stereo,
          entity.bondIdInMicroMode,
          entity,
          entity.cip,
        );
      } else if (entity instanceof RxnArrow) {
        filteredDrawingEntitiesManager.addRxnArrowModelChange(
          entity.type,
          entity.startEndPosition,
          entity.height,
          entity.initiallySelected,
          undefined,
          entity,
        );
      } else if (entity instanceof MultitailArrow) {
        filteredDrawingEntitiesManager.addMultitailArrowArrowModelChange(
          entity.toKetNode(),
          undefined,
          entity,
        );
      } else if (entity instanceof RxnPlus) {
        filteredDrawingEntitiesManager.addRxnPlusModelChange(
          entity.position,
          entity.initiallySelected,
          entity,
        );
      } else {
        DrawingEntitiesManager.addStaticObjectModelChange(
          filteredDrawingEntitiesManager,
          entity,
        );
      }
    });

    return filteredDrawingEntitiesManager;
  }

  /**
  Whether `calculateMacromoleculeProperties` (the public `Ketcher` API and
  the macromolecule properties panel) can run for the current canvas
  selection, or the whole canvas when nothing is selected. Shared so the
  API and the UI never disagree about which structures are eligible.
  */
  public canCalculateMacromoleculeProperties(): boolean {
    const selectionDrawingEntitiesManager = this.filterSelection();
    const hasNoSelection = !selectionDrawingEntitiesManager.hasDrawingEntities;
    const targetDrawingEntitiesManager =
      selectionDrawingEntitiesManager.hasDrawingEntities
        ? selectionDrawingEntitiesManager
        : this;

    const chainsCollection = ChainsCollection.fromMonomers([
      ...targetDrawingEntitiesManager.monomers.values(),
    ]);
    const firstMonomer = chainsCollection.firstNode?.monomer;
    const allowedMonomers = new Set(
      targetDrawingEntitiesManager.monomers.values(),
    );
    const areAllMonomersConnectedByCovalentOrHydrogenBonds =
      !firstMonomer ||
      chainsCollection.chains.reduce(
        (totalMonomerCount, chain) => totalMonomerCount + chain.monomers.length,
        0,
      ) <=
        getAllConnectedMonomersRecursively(firstMonomer, allowedMonomers)
          .length;

    const hasNoChainsButMultipleFragments =
      chainsCollection.chains.length === 0 &&
      [...targetDrawingEntitiesManager.monomers.values()].filter(
        (monomer) => monomer.monomerItem.props.isMicromoleculeFragment,
      ).length > 1;

    return (
      areAllMonomersConnectedByCovalentOrHydrogenBonds &&
      targetDrawingEntitiesManager.hasDrawingEntities &&
      !(hasNoSelection && hasNoChainsButMultipleFragments)
    );
  }

  private static addStaticObjectModelChange(
    targetDrawingEntitiesManager: DrawingEntitiesManager,
    entity: DrawingEntity,
  ) {
    if (entity instanceof SimpleObject) {
      targetDrawingEntitiesManager.addSimpleObjectModelChange(
        entity.mode,
        entity.pos,
        entity.initiallySelected,
        entity,
      );
    } else if (entity instanceof Image) {
      targetDrawingEntitiesManager.addImageModelChange(
        entity.bitmap,
        entity.pos,
        entity.initiallySelected,
        entity,
      );
    } else if (entity instanceof Text) {
      targetDrawingEntitiesManager.addTextModelChange(
        entity.content,
        entity.position,
        entity.initiallySelected,
        entity.pos,
        entity,
      );
    }
  }

  public centerMacroStructure() {
    const centerPointOfModel = Coordinates.canvasToModel(
      this.getCurrentCenterPointOfCanvas(),
    );
    const structCenter = this.getMacroStructureCenter();
    const offset = Vec2.diff(centerPointOfModel, structCenter);

    this.allEntities.forEach(([, entity]) => {
      this.moveDrawingEntityModelChange(entity, offset);
    });
  }

  public getCurrentCenterPointOfCanvas() {
    const editor = provideEditorInstance();
    const originalCenterPointOfCanvas = new Vec2(
      editor.canvasOffset.width / 2,
      editor.canvasOffset.height / 2,
    );
    return Coordinates.viewToCanvas(originalCenterPointOfCanvas);
  }

  public getMacroStructureCenter() {
    let xmin = 1e50;
    let ymin = xmin;
    let xmax = -xmin;
    let ymax = -ymin;

    this.monomers.forEach((monomer: BaseMonomer) => {
      xmin = Math.min(xmin, monomer.position.x);
      ymin = Math.min(ymin, monomer.position.y);
      xmax = Math.max(xmax, monomer.position.x);
      ymax = Math.max(ymax, monomer.position.y);
    });
    this.polymerBonds.forEach((bond: PolymerBond) => {
      xmin = Math.min(xmin, bond.position.x);
      ymin = Math.min(ymin, bond.position.y);
      xmax = Math.max(xmax, bond.position.x);
      ymax = Math.max(ymax, bond.position.y);
    });
    return new Vec2((xmin + xmax) / 2, (ymin + ymax) / 2);
  }

  public rerenderMolecules() {
    const editor = provideEditorInstance();

    this.atoms.forEach((atom) => {
      editor.renderersContainer.deleteAtom(atom);
      editor.renderersContainer.addAtom(atom);
    });

    this.bonds.forEach((bond) => {
      editor.renderersContainer.deleteBond(bond);
      editor.renderersContainer.addBond(bond);
    });

    this.rxnArrows.forEach((rxnArrow) => {
      editor.renderersContainer.deleteRxnArrow(rxnArrow);
      editor.renderersContainer.addRxnArrow(rxnArrow);
    });

    this.multitailArrows.forEach((multitailArrow) => {
      editor.renderersContainer.deleteMultitailArrow(multitailArrow);
      editor.renderersContainer.addMultitailArrow(multitailArrow);
    });

    this.rxnPluses.forEach((rxnPlus) => {
      editor.renderersContainer.deleteRxnPlus(rxnPlus);
      editor.renderersContainer.addRxnPlus(rxnPlus);
    });

    this.simpleObjects.forEach((simpleObject) => {
      editor.renderersContainer.deleteSimpleObject(simpleObject);
      editor.renderersContainer.addSimpleObject(simpleObject);
    });

    this.images.forEach((image) => {
      editor.renderersContainer.deleteImage(image);
      editor.renderersContainer.addImage(image);
    });

    this.texts.forEach((text) => {
      editor.renderersContainer.deleteText(text);
      editor.renderersContainer.addText(text);
    });

    this.sgroups.forEach((sgroup) => {
      editor.renderersContainer.deleteSGroup(sgroup);
      editor.renderersContainer.addSGroup(sgroup);
    });
    this.stereoFlags.forEach((flag) => {
      editor.renderersContainer.deleteStereoFlag(flag);
      editor.renderersContainer.addStereoFlag(flag);
    });
    this.rgroups.forEach((rgroupDrawingEntity) => {
      editor.renderersContainer.deleteRGroup(rgroupDrawingEntity);
      editor.renderersContainer.addRGroup(rgroupDrawingEntity);
    });
    this.rgroupAttachmentPoints.forEach(
      (rgroupAttachmentPointDrawingEntity) => {
        editor.renderersContainer.deleteRGroupAttachmentPoint(
          rgroupAttachmentPointDrawingEntity,
        );
        editor.renderersContainer.addRGroupAttachmentPoint(
          rgroupAttachmentPointDrawingEntity,
        );
      },
    );
  }

  public applyMonomersSequenceLayout() {
    const chainsCollection = ChainsCollection.fromMonomers([
      ...this.monomers.values(),
    ]);

    chainsCollection.rearrange();
    this.rerenderMolecules();
    SequenceRenderer.show(chainsCollection);

    return chainsCollection;
  }

  public clearCanvas() {
    const editor = provideEditorInstance();

    // TODO rewrite to work with base class (drawingEntity)

    this.monomers.forEach((monomer) => {
      editor.renderersContainer.deleteMonomer(monomer);
    });

    this.polymerBonds.forEach((polymerBond) => {
      editor.renderersContainer.deletePolymerBond(polymerBond);
    });

    this.monomerToAtomBonds.forEach((monomerToAtomBond) => {
      editor.renderersContainer.deleteMonomerToAtomBond(monomerToAtomBond);
    });

    this.atoms.forEach((atom) => {
      editor.renderersContainer.deleteAtom(atom);
    });

    this.bonds.forEach((bond) => {
      editor.renderersContainer.deleteBond(bond);
    });

    this.rxnArrows.forEach((bond) => {
      editor.renderersContainer.deleteRxnArrow(bond);
    });

    this.multitailArrows.forEach((bond) => {
      editor.renderersContainer.deleteMultitailArrow(bond);
    });

    this.rxnPluses.forEach((rxnPlus) => {
      editor.renderersContainer.deleteRxnPlus(rxnPlus);
    });

    this.simpleObjects.forEach((simpleObject) => {
      editor.renderersContainer.deleteSimpleObject(simpleObject);
    });

    this.images.forEach((image) => {
      editor.renderersContainer.deleteImage(image);
    });

    this.texts.forEach((text) => {
      editor.renderersContainer.deleteText(text);
    });

    this.stereoFlags.forEach((stereoFlag) => {
      editor.renderersContainer.deleteStereoFlag(stereoFlag);
    });

    this.sgroups.forEach((sgroup) => {
      editor.renderersContainer.deleteSGroup(sgroup);
    });

    this.rgroups.forEach((rgroupDrawingEntity) => {
      editor.renderersContainer.deleteRGroup(rgroupDrawingEntity);
    });

    this.rgroupAttachmentPoints.forEach(
      (rgroupAttachmentPointDrawingEntity) => {
        editor.renderersContainer.deleteRGroupAttachmentPoint(
          rgroupAttachmentPointDrawingEntity,
        );
      },
    );

    SequenceRenderer.clear();
  }

  public applyFlexLayoutMode(shouldRedrawBonds = false) {
    const editor = provideEditorInstance();
    const command = new Command();

    if (shouldRedrawBonds) {
      command.merge(this.redrawBonds());
    }

    this.detectBondsOverlappedByMonomers();

    this.monomers.forEach((monomer) => {
      editor.renderersContainer.deleteMonomer(monomer);
      editor.renderersContainer.addMonomer(monomer);
    });

    this.polymerBonds.forEach((polymerBond) => {
      editor.renderersContainer.deletePolymerBond(polymerBond);
      editor.renderersContainer.addPolymerBond(polymerBond);
    });

    this.rerenderMolecules();

    this.monomerToAtomBonds.forEach((monomerToAtomBond) => {
      editor.renderersContainer.deleteMonomerToAtomBond(monomerToAtomBond);
      editor.renderersContainer.addMonomerToAtomBond(monomerToAtomBond);
    });

    return command;
  }

  public rerenderBondsOverlappedByMonomers() {
    const editor = provideEditorInstance();

    if (editor.mode.modeName === 'sequence-layout-mode') {
      return;
    }

    const monomersToCheck = this.selectedEntities
      .filter(([, entity]) => entity instanceof BaseMonomer)
      .map(([, entity]) => entity as BaseMonomer);
    const outstandingBonds = this.polymerBondsArray.filter((polymerBond) =>
      monomersToCheck.some(
        (monomer) =>
          polymerBond.firstMonomer !== monomer &&
          polymerBond.secondMonomer !== monomer,
      ),
    );

    outstandingBonds.forEach((polymerBond) => {
      const previousIsOverlappedByMonomer = polymerBond.isOverlappedByMonomer;
      // Check overlap against ALL monomers, not just the moved ones
      polymerBond.isOverlappedByMonomer =
        this.checkBondForOverlapsByMonomers(polymerBond);
      if (polymerBond.isOverlappedByMonomer === previousIsOverlappedByMonomer) {
        return;
      }

      editor.renderersContainer.deletePolymerBond(polymerBond, false, false);
      editor.renderersContainer.addPolymerBond(polymerBond, false);
    });
  }

  public getAllSelectedEntitiesForEntities(drawingEntities: DrawingEntity[]) {
    const command = new Command();
    const editor = provideEditorInstance();
    editor.events.selectEntities.dispatch(drawingEntities);
    const newDrawingEntities = drawingEntities.reduce(
      (
        selectedDrawingEntities: DrawingEntity[],
        drawingEntity: DrawingEntity,
      ) => {
        const result =
          editor.drawingEntitiesManager.getAllSelectedEntitiesForSingleEntity(
            drawingEntity,
            true,
            selectedDrawingEntities,
          );
        result.drawingEntities.forEach((entity) =>
          command.addOperation(new DrawingEntitySelectOperation(entity)),
        );
        return [...selectedDrawingEntities, ...result.drawingEntities];
      },
      [],
    );
    return { command, drawingEntities: newDrawingEntities };
  }

  private getAllSelectedEntitiesForSGroup(
    sgroupDrawingEntity: SGroupDrawingEntity,
    selectedDrawingEntities?: DrawingEntity[],
  ) {
    const command = new Command();
    const drawingEntities: DrawingEntity[] = [];
    const struct = sgroupDrawingEntity.monomer.monomerItem.struct;
    const sgroupAtomIds: Set<number> = new Set(
      SGroup.getAtoms(struct, sgroupDrawingEntity.sgroup),
    );
    const sgroupBondIds: Set<number> = new Set(
      SGroup.getBonds(struct, sgroupDrawingEntity.sgroup),
    );
    const addDrawingEntity = (drawingEntity: DrawingEntity) => {
      if (
        drawingEntities.includes(drawingEntity) ||
        selectedDrawingEntities?.includes(drawingEntity)
      ) {
        return;
      }

      drawingEntity.turnOnSelection();
      drawingEntities.push(drawingEntity);
      command.addOperation(new DrawingEntitySelectOperation(drawingEntity));
    };

    this.atoms.forEach((atom) => {
      if (
        atom.monomer === sgroupDrawingEntity.monomer &&
        sgroupAtomIds.has(atom.atomIdInMicroMode)
      ) {
        addDrawingEntity(atom);
      }
    });

    this.bonds.forEach((bond) => {
      if (
        bond.firstAtom.monomer === sgroupDrawingEntity.monomer &&
        bond.secondAtom.monomer === sgroupDrawingEntity.monomer &&
        sgroupBondIds.has(bond.bondIdInMicroMode)
      ) {
        addDrawingEntity(bond);
      }
    });

    return { command, drawingEntities };
  }

  // Clicking the macro overlay for an R-group definition's brackets, or for
  // an R-group attachment-point marker, selects its underlying atom(s)
  // instead of the (non-selectable) RGroupDrawingEntity /
  // RGroupAttachmentPointDrawingEntity itself - the atoms are already
  // independently selectable/movable, and RGroupRenderer /
  // RGroupAttachmentPointRenderer already recompute their overlay from
  // those atoms' positions on every render, so selecting them achieves
  // "select and move the R-group" without a new composite-entity
  // selection/move path.
  private getAllSelectedEntitiesForAtoms(
    atoms: Atom[],
    selectedDrawingEntities?: DrawingEntity[],
  ) {
    const command = new Command();
    const drawingEntities: DrawingEntity[] = [];

    atoms.forEach((atom) => {
      if (
        drawingEntities.includes(atom) ||
        selectedDrawingEntities?.includes(atom)
      ) {
        return;
      }

      atom.turnOnSelection();
      drawingEntities.push(atom);
      command.addOperation(new DrawingEntitySelectOperation(atom));
    });

    return { command, drawingEntities };
  }

  public getAllSelectedEntitiesForSingleEntity(
    drawingEntity: DrawingEntity,
    shouldSelectConnectedBonds = true,
    selectedDrawingEntities?: DrawingEntity[],
  ) {
    if (drawingEntity instanceof SGroupDrawingEntity) {
      return this.getAllSelectedEntitiesForSGroup(
        drawingEntity,
        selectedDrawingEntities,
      );
    }

    if (drawingEntity instanceof RGroupDrawingEntity) {
      return this.getAllSelectedEntitiesForAtoms(
        drawingEntity.memberAtoms,
        selectedDrawingEntities,
      );
    }

    if (drawingEntity instanceof RGroupAttachmentPointDrawingEntity) {
      return this.getAllSelectedEntitiesForAtoms(
        [drawingEntity.atom],
        selectedDrawingEntities,
      );
    }

    const command = new Command();
    command.addOperation(new DrawingEntitySelectOperation(drawingEntity));
    drawingEntity.turnOnSelection();
    let drawingEntities: DrawingEntity[] = [drawingEntity];

    const editor = provideEditorInstance();
    if (
      editor.mode.modeName !== 'sequence-layout-mode' ||
      drawingEntity instanceof PolymerBond
    ) {
      return { command, drawingEntities };
    }
    if (drawingEntity instanceof Sugar && drawingEntity.isPartOfRNA) {
      const sugar = drawingEntity;
      if (isValidNucleoside(sugar)) {
        const nucleoside = Nucleoside.fromSugar(sugar);
        drawingEntities = nucleoside.monomers;
      } else if (isValidNucleotide(sugar)) {
        const nucleotide = Nucleotide.fromSugar(sugar);
        drawingEntities = nucleotide.monomers;
      }
      drawingEntities.forEach((entity) => {
        if (entity instanceof Sugar) {
          return;
        }

        entity.turnOnSelection();
        command.addOperation(new DrawingEntitySelectOperation(entity));
      });
    }
    drawingEntities.forEach((entity) => {
      const monomer = entity as BaseMonomer;
      if (shouldSelectConnectedBonds && monomer.hasBonds) {
        monomer.forEachBond((polymerBond) => {
          if (
            selectedDrawingEntities?.includes(polymerBond) ||
            drawingEntities.includes(polymerBond) ||
            !(polymerBond instanceof PolymerBond) ||
            !polymerBond.getAnotherMonomer(monomer)?.selected
          ) {
            return;
          }

          drawingEntities.push(polymerBond);
          polymerBond.turnOnSelection();
          command.addOperation(new DrawingEntitySelectOperation(polymerBond));
        });
      }
    });
    return { command, drawingEntities };
  }

  public validateIfApplicableForFasta() {
    if (
      this.monomers.size === 0 &&
      this.micromoleculesHiddenEntities.atoms.size > 0
    ) {
      return false;
    }

    const monomerTypes: Set<string | undefined> = new Set();
    let isValid = true;

    this.monomers.forEach((monomer) => {
      let monomerType = monomer.monomerItem.props.MonomerType;

      if (monomer instanceof AmbiguousMonomer) {
        monomerType =
          monomer.monomerClass === KetMonomerClass.CHEM
            ? MONOMER_CONST.CHEM
            : monomer.monomers[0].monomerItem.props.MonomerType;
      }
      monomerTypes.add(monomerType);
      if (monomerType === MONOMER_CONST.CHEM || monomerTypes.size > 1) {
        isValid = false;
      }
    });

    return isValid;
  }

  /**
  Returns true when the canvas contains both RNA and DNA sequences.

  Both monomer types share MonomerType='RNA' in the library, so they cannot
  be distinguished via the generic monomerTypes Set used in
  validateIfApplicableForFasta(). This check is therefore kept separate so
  that formats which CAN represent mixed RNA/DNA (e.g. IDT) do not trigger
  a false validation error.

  Detection strategy:
   - Split nucleotides: inspect the Sugar monomer label ('R' = RNA, 'dR' = DNA)
   - Unsplit nucleotides: inspect MonomerClass (KetMonomerClass.RNA vs .DNA)
  */
  public hasRnaAndDnaMix(): boolean {
    let hasRnaContent = false;
    let hasDnaContent = false;

    this.monomers.forEach((monomer) => {
      if (monomer instanceof Sugar) {
        if (monomer.monomerItem.label === RNA_DNA_NON_MODIFIED_PART.SUGAR_RNA) {
          hasRnaContent = true;
        } else if (
          monomer.monomerItem.label === RNA_DNA_NON_MODIFIED_PART.SUGAR_DNA
        ) {
          hasDnaContent = true;
        }
      } else if (monomer instanceof UnsplitNucleotide) {
        if (monomer.monomerItem.props.MonomerClass === KetMonomerClass.RNA) {
          hasRnaContent = true;
        } else if (
          monomer.monomerItem.props.MonomerClass === KetMonomerClass.DNA
        ) {
          hasDnaContent = true;
        }
      }
    });

    return hasRnaContent && hasDnaContent;
  }

  public moveMonomer(monomer: BaseMonomer, position: Vec2) {
    const oldMonomerPosition = monomer.position;
    const command = new Command();
    const operation = new MonomerMoveOperation(
      this.rearrangeChainModelChange.bind(this, monomer, position),
      this.rearrangeChainModelChange.bind(this, monomer, oldMonomerPosition),
    );
    command.addOperation(operation);

    return command;
  }

  public removeHoverForAllMonomers() {
    const command = new Command();
    this.monomers.forEach((monomer) => {
      if (!monomer.hovered) {
        return;
      }

      monomer.turnOffHover();
      monomer.turnOffAttachmentPointsVisibility();

      command.addOperation(new MonomerHoverOperation(monomer, true));
    });

    return command;
  }

  private reconnectPolymerBondModelChange(
    polymerBond: PolymerBond,
    {
      newFirstMonomerAttachmentPoint,
      newSecondMonomerAttachmentPoint,
      initialFirstMonomerAttachmentPoint,
      initialSecondMonomerAttachmentPoint,
    }: {
      newFirstMonomerAttachmentPoint: AttachmentPointName;
      newSecondMonomerAttachmentPoint: AttachmentPointName;
      initialFirstMonomerAttachmentPoint: AttachmentPointName;
      initialSecondMonomerAttachmentPoint: AttachmentPointName;
    },
  ) {
    polymerBond.firstMonomer.unsetBond(initialFirstMonomerAttachmentPoint);
    polymerBond.secondMonomer?.unsetBond(initialSecondMonomerAttachmentPoint);

    polymerBond.firstMonomer.setBond(
      newFirstMonomerAttachmentPoint,
      polymerBond,
    );
    polymerBond.secondMonomer?.setBond(
      newSecondMonomerAttachmentPoint,
      polymerBond,
    );

    return polymerBond;
  }

  public reconnectPolymerBond(
    polymerBond: PolymerBond,
    newFirstMonomerAttachmentPoint: AttachmentPointName,
    newSecondMonomerAttachmentPoint: AttachmentPointName,
    initialFirstMonomerAttachmentPoint: AttachmentPointName,
    initialSecondMonomerAttachmentPoint: AttachmentPointName,
  ) {
    const command = new Command();

    command.addOperation(
      new ReconnectPolymerBondOperation(
        this.reconnectPolymerBondModelChange.bind(this, polymerBond, {
          newFirstMonomerAttachmentPoint,
          newSecondMonomerAttachmentPoint,
          initialFirstMonomerAttachmentPoint,
          initialSecondMonomerAttachmentPoint,
        }),
        this.reconnectPolymerBondModelChange.bind(this, polymerBond, {
          newFirstMonomerAttachmentPoint: initialFirstMonomerAttachmentPoint,
          newSecondMonomerAttachmentPoint: initialSecondMonomerAttachmentPoint,
          initialFirstMonomerAttachmentPoint: newFirstMonomerAttachmentPoint,
          initialSecondMonomerAttachmentPoint: newSecondMonomerAttachmentPoint,
        }),
        polymerBond,
      ),
    );

    return command;
  }

  private addAmbiguousMonomerChangeModel(
    variantMonomerItem: AmbiguousMonomerType,
    position: Vec2,
    _monomer?: BaseMonomer,
  ) {
    if (_monomer) {
      this.monomers.set(_monomer.id, _monomer);

      return _monomer;
    }

    const monomer = new AmbiguousMonomer(variantMonomerItem, position);

    this.monomers.set(monomer.id, monomer);

    return monomer;
  }

  public addAmbiguousMonomer(
    ambiguousMonomerItem: AmbiguousMonomerType,
    position: Vec2,
  ) {
    const command = new Command();
    const operation = new MonomerAddOperation(
      this.addAmbiguousMonomerChangeModel.bind(
        this,
        ambiguousMonomerItem,
        position,
      ),
      this.deleteMonomerChangeModel.bind(this),
    );

    command.addOperation(operation);

    return command;
  }

  private addAtomChangeModel(
    position: Vec2,
    monomer: BaseMonomer,
    atomIdInMicroMode: number,
    label: CoreAtomLabel,
    properties?: AtomProperties,
    _atom?: Atom,
  ) {
    if (_atom) {
      this.atoms.set(_atom.id, _atom);

      return _atom;
    }

    const atom = new Atom(
      position,
      monomer,
      atomIdInMicroMode,
      label,
      properties,
    );

    this.atoms.set(atom.id, atom);

    return atom;
  }

  public addAtom(
    position: Vec2,
    monomer: BaseMonomer,
    atomIdInMicroMode: number,
    label: CoreAtomLabel,
    properties?: AtomProperties,
  ) {
    const command = new Command();
    const atomAddOperation = new AtomAddOperation(
      (atom?: Atom) =>
        this.addAtomChangeModel(
          position,
          monomer,
          atomIdInMicroMode,
          label,
          properties,
          atom,
        ),
      this.deleteAtomChangeModel.bind(this),
    );

    command.addOperation(atomAddOperation);

    return command;
  }

  private deleteAtomChangeModel(atom: Atom) {
    this.atoms.delete(atom.id);

    return atom;
  }

  private deleteAtom(atom: Atom, shouldDeleteConnectedEntities = true) {
    const command = new Command();

    command.addOperation(
      new AtomDeleteOperation(
        atom,
        this.deleteAtomChangeModel.bind(this, atom),
        () =>
          this.addAtomChangeModel(
            atom.position,
            atom.monomer,
            atom.atomIdInMicroMode,
            atom.label,
            atom.properties,
            atom,
          ),
      ),
    );

    if (shouldDeleteConnectedEntities) {
      atom.bonds.forEach((bond) => {
        if (bond.selected) {
          return;
        }
        if (bond instanceof Bond) {
          command.merge(this.deleteBond(bond));
        }
      });

      this.monomerToAtomBonds.forEach((monomerToAtomBond) => {
        if (monomerToAtomBond.atom === atom && !monomerToAtomBond.selected) {
          command.merge(this.deleteMonomerToAtomBond(monomerToAtomBond));
        }
      });
    }

    this.detachAtomFromRGroups(atom, command);

    return command;
  }

  private addBondChangeModel(
    firstAtom: Atom,
    secondAtom: Atom,
    type: number,
    stereo: number,
    bondIdInMicroMode: number,
    _bond?: Bond,
    cip?: BondCIP | null,
  ) {
    if (_bond) {
      this.bonds.set(_bond.id, _bond);

      return _bond;
    }

    const bond = new Bond(
      firstAtom,
      secondAtom,
      bondIdInMicroMode,
      type,
      stereo,
      cip,
    );

    this.bonds.set(bond.id, bond);
    firstAtom.addBond(bond);
    secondAtom.addBond(bond);

    return bond;
  }

  public addBond(
    firstAtom: Atom,
    secondAtom: Atom,
    type: number,
    stereo: number,
    bondIdInMicroMode: number,
    cip?: BondCIP | null,
  ) {
    const command = new Command();
    const bondAddOperation = new BondAddOperation(
      (bond?: Bond) =>
        this.addBondChangeModel(
          firstAtom,
          secondAtom,
          type,
          stereo,
          bondIdInMicroMode,
          bond,
          cip,
        ),
      (bond: Bond) => this.deleteBondChangeModel(bond),
    );

    command.addOperation(bondAddOperation);

    return command;
  }

  private deleteBondChangeModel(bond: Bond) {
    this.bonds.delete(bond.id);

    const firstAtom = bond.firstAtom;
    const secondAtom = bond.secondAtom;
    [firstAtom, secondAtom].forEach((atom) => {
      atom.deleteBond(bond.id);
    });

    return bond;
  }

  private deleteBond(bond: Bond, shouldDeleteDisconnectedAtoms = true) {
    const command = new Command();

    command.addOperation(
      new BondDeleteOperation(
        bond,
        this.deleteBondChangeModel.bind(this, bond),
        (bond: Bond) =>
          this.addBondChangeModel(
            bond.firstAtom,
            bond.secondAtom,
            bond.type,
            bond.stereo,
            bond.bondIdInMicroMode,
            bond,
          ),
      ),
    );

    const firstAtom = bond.firstAtom;
    const secondAtom = bond.secondAtom;
    [firstAtom, secondAtom].forEach((atom) => {
      atom.deleteBond(bond.id);

      if (
        !shouldDeleteDisconnectedAtoms ||
        !atom.bonds.every((atomBond) => atomBond instanceof MonomerToAtomBond)
      ) {
        return;
      }

      this.monomerToAtomBonds.forEach((monomerToAtomBond) => {
        if (monomerToAtomBond.atom !== atom || monomerToAtomBond.selected) {
          return;
        }
        command.merge(this.deleteAtom(atom, true));
      });
    });
    return command;
  }

  private addSGroupChangeModel(
    sgroup: SGroup,
    monomer: BaseMonomer,
    sgroupIdInMicroMode: number,
    existingSGroupDrawingEntity?: SGroupDrawingEntity,
  ) {
    if (existingSGroupDrawingEntity) {
      this.sgroups.set(
        existingSGroupDrawingEntity.id,
        existingSGroupDrawingEntity,
      );

      return existingSGroupDrawingEntity;
    }

    const sgroupDrawingEntity = new SGroupDrawingEntity(
      sgroup,
      monomer,
      sgroupIdInMicroMode,
    );

    this.sgroups.set(sgroupDrawingEntity.id, sgroupDrawingEntity);

    return sgroupDrawingEntity;
  }

  public addSGroup(
    sgroup: SGroup,
    monomer: BaseMonomer,
    sgroupIdInMicroMode: number,
  ) {
    const command = new Command();
    const sgroupAddOperation = new SGroupAddOperation(
      (sgroupDrawingEntity?: SGroupDrawingEntity) =>
        this.addSGroupChangeModel(
          sgroup,
          monomer,
          sgroupIdInMicroMode,
          sgroupDrawingEntity,
        ),
      this.deleteSGroupChangeModel.bind(this),
    );

    command.addOperation(sgroupAddOperation);

    return command;
  }

  private addRGroupChangeModel(
    rgroupNumber: number,
    attributes: RGroupAttributes,
    memberAtoms: Atom[],
    existingRGroupDrawingEntity?: RGroupDrawingEntity,
  ) {
    if (existingRGroupDrawingEntity) {
      this.rgroups.set(
        existingRGroupDrawingEntity.id,
        existingRGroupDrawingEntity,
      );

      return existingRGroupDrawingEntity;
    }

    const rgroupDrawingEntity = new RGroupDrawingEntity(
      rgroupNumber,
      attributes,
      memberAtoms,
    );

    this.rgroups.set(rgroupDrawingEntity.id, rgroupDrawingEntity);

    return rgroupDrawingEntity;
  }

  private findRGroupDrawingEntityByNumber(rgroupNumber: number) {
    return [...this.rgroups.values()].find(
      (rgroupDrawingEntity) =>
        rgroupDrawingEntity.rgroupNumber === rgroupNumber,
    );
  }

  private setRGroupStateChangeModel(
    rgroupDrawingEntity: RGroupDrawingEntity,
    memberAtoms: Atom[],
    attributes: RGroupAttributes,
  ) {
    rgroupDrawingEntity.memberAtoms = memberAtoms;
    rgroupDrawingEntity.hasRestHydrogen = attributes.resth ?? false;
    rgroupDrawingEntity.range = attributes.range ?? '';
    rgroupDrawingEntity.ifthen = attributes.ifthen ?? 0;
  }

  private setRGroupMemberAtomsChangeModel(
    rgroupDrawingEntity: RGroupDrawingEntity,
    memberAtoms: Atom[],
  ) {
    rgroupDrawingEntity.memberAtoms = memberAtoms;
  }

  // Detaches a deleted atom from every R-group definition/attachment-point
  // overlay that still referenced it, so `RGroupRenderer` /
  // `RGroupAttachmentPointRenderer` - which recompute their geometry from
  // `memberAtoms`/`atom` on every render (see `rerenderRGroups`) - stop
  // reading a nonexistent atom's position instead of redrawing the marker
  // at its last location or throwing while resolving its bond direction.
  // Called from `deleteAtom` for every atom deletion, not just ones coming
  // through R-group-aware editor actions, since any atom with an R-group
  // attachment point or R-group membership can be erased directly.
  private detachAtomFromRGroups(atom: Atom, command: Command) {
    this.rgroups.forEach((rgroupDrawingEntity) => {
      if (!rgroupDrawingEntity.memberAtoms.includes(atom)) {
        return;
      }

      command.addOperation(
        new RGroupMemberAtomRemoveOperation(
          rgroupDrawingEntity,
          atom,
          this.setRGroupMemberAtomsChangeModel.bind(this),
        ),
      );
    });

    this.rgroupAttachmentPoints.forEach(
      (rgroupAttachmentPointDrawingEntity) => {
        if (rgroupAttachmentPointDrawingEntity.atom !== atom) {
          return;
        }

        command.merge(
          this.deleteRGroupAttachmentPoint(rgroupAttachmentPointDrawingEntity),
        );
      },
    );
  }

  public addRGroup(
    rgroupNumber: number,
    attributes: RGroupAttributes,
    memberAtoms: Atom[],
  ) {
    const command = new Command();
    const existingRGroupDrawingEntity =
      this.findRGroupDrawingEntityByNumber(rgroupNumber);

    if (existingRGroupDrawingEntity) {
      // A definition for this R-group number is already on the canvas
      // (from a prior load/paste): merge the newly-converted fragment's
      // member atoms into it and overwrite its attributes, instead of
      // creating a second, duplicate definition for the same number.
      command.addOperation(
        new RGroupMergeOperation(
          existingRGroupDrawingEntity,
          memberAtoms,
          attributes,
          this.setRGroupStateChangeModel.bind(this),
        ),
      );

      return command;
    }

    const rgroupAddOperation = new RGroupAddOperation(
      (rgroupDrawingEntity?: RGroupDrawingEntity) =>
        this.addRGroupChangeModel(
          rgroupNumber,
          attributes,
          memberAtoms,
          rgroupDrawingEntity,
        ),
      this.deleteRGroupChangeModel.bind(this),
    );

    command.addOperation(rgroupAddOperation);

    return command;
  }

  private deleteRGroupChangeModel(rgroupDrawingEntity: RGroupDrawingEntity) {
    this.rgroups.delete(rgroupDrawingEntity.id);

    return rgroupDrawingEntity;
  }

  public deleteRGroup(rgroupDrawingEntity: RGroupDrawingEntity) {
    const command = new Command();

    command.addOperation(
      new RGroupDeleteOperation(
        rgroupDrawingEntity,
        this.deleteRGroupChangeModel.bind(this),
        (rgroupToRestore: RGroupDrawingEntity) =>
          this.addRGroupChangeModel(
            rgroupToRestore.rgroupNumber,
            rgroupToRestore.getAttributes(),
            rgroupToRestore.memberAtoms,
            rgroupToRestore,
          ),
      ),
    );

    return command;
  }

  private addRGroupAttachmentPointChangeModel(
    atom: Atom,
    type: RGroupAttachmentPointType,
    existingRGroupAttachmentPointDrawingEntity?: RGroupAttachmentPointDrawingEntity,
  ) {
    if (existingRGroupAttachmentPointDrawingEntity) {
      this.rgroupAttachmentPoints.set(
        existingRGroupAttachmentPointDrawingEntity.id,
        existingRGroupAttachmentPointDrawingEntity,
      );
      atom.setRGroupAttachmentPoint(existingRGroupAttachmentPointDrawingEntity);

      return existingRGroupAttachmentPointDrawingEntity;
    }

    const rgroupAttachmentPointDrawingEntity =
      new RGroupAttachmentPointDrawingEntity(atom, type);

    this.rgroupAttachmentPoints.set(
      rgroupAttachmentPointDrawingEntity.id,
      rgroupAttachmentPointDrawingEntity,
    );
    atom.setRGroupAttachmentPoint(rgroupAttachmentPointDrawingEntity);

    return rgroupAttachmentPointDrawingEntity;
  }

  public addRGroupAttachmentPoint(atom: Atom, type: RGroupAttachmentPointType) {
    const command = new Command();
    const rgroupAttachmentPointAddOperation =
      new RGroupAttachmentPointAddOperation(
        (
          rgroupAttachmentPointDrawingEntity?: RGroupAttachmentPointDrawingEntity,
        ) =>
          this.addRGroupAttachmentPointChangeModel(
            atom,
            type,
            rgroupAttachmentPointDrawingEntity,
          ),
        this.deleteRGroupAttachmentPointChangeModel.bind(this),
      );

    command.addOperation(rgroupAttachmentPointAddOperation);

    return command;
  }

  private deleteRGroupAttachmentPointChangeModel(
    rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity,
  ) {
    this.rgroupAttachmentPoints.delete(rgroupAttachmentPointDrawingEntity.id);
    rgroupAttachmentPointDrawingEntity.atom.clearRGroupAttachmentPoint();

    return rgroupAttachmentPointDrawingEntity;
  }

  public deleteRGroupAttachmentPoint(
    rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity,
  ) {
    const command = new Command();

    command.addOperation(
      new RGroupAttachmentPointDeleteOperation(
        rgroupAttachmentPointDrawingEntity,
        this.deleteRGroupAttachmentPointChangeModel.bind(this),
        (entityToRestore: RGroupAttachmentPointDrawingEntity) =>
          this.addRGroupAttachmentPointChangeModel(
            entityToRestore.atom,
            entityToRestore.type,
            entityToRestore,
          ),
      ),
    );

    return command;
  }

  public isRGroupAttachmentPointNumberingRequired(): boolean {
    return isRGroupAttachmentPointNumberingRequired(
      this.rgroupAttachmentPoints.values(),
      (rgroupAttachmentPointDrawingEntity) =>
        rgroupAttachmentPointDrawingEntity.type === 'secondary',
    );
  }

  private deleteSGroupChangeModel(sgroupDrawingEntity: SGroupDrawingEntity) {
    this.sgroups.delete(sgroupDrawingEntity.id);

    return sgroupDrawingEntity;
  }

  private deleteSGroup(sgroupDrawingEntity: SGroupDrawingEntity) {
    const command = new Command();

    command.addOperation(
      new SGroupDeleteOperation(
        sgroupDrawingEntity,
        this.deleteSGroupChangeModel.bind(this, sgroupDrawingEntity),
        (sgroupToRestore: SGroupDrawingEntity) =>
          this.addSGroupChangeModel(
            sgroupToRestore.sgroup,
            sgroupToRestore.monomer,
            sgroupToRestore.sgroupIdInMicroMode,
            sgroupToRestore,
          ),
      ),
    );

    return command;
  }

  public addMonomerToAtomBondChangeModel(
    monomer: BaseMonomer,
    atom: Atom,
    attachmentPoint: AttachmentPointName,
    _monomerToAtomBond?: MonomerToAtomBond,
  ) {
    if (_monomerToAtomBond) {
      this.monomerToAtomBonds.set(_monomerToAtomBond.id, _monomerToAtomBond);
      monomer.setBond(attachmentPoint, _monomerToAtomBond);
      atom.addBond(_monomerToAtomBond);
      return _monomerToAtomBond;
    }

    const monomerToAtomBond = new MonomerToAtomBond(monomer, atom);
    atom.addBond(monomerToAtomBond);
    this.monomerToAtomBonds.set(monomerToAtomBond.id, monomerToAtomBond);

    monomerToAtomBond.moveToLinkedEntities();
    monomer.setBond(attachmentPoint, monomerToAtomBond);
    monomer.turnOffAttachmentPointsVisibility();
    monomer.turnOffHover();

    return monomerToAtomBond;
  }

  private deleteMonomerToAtomBondChangeModel(
    monomerAtomBond: MonomerToAtomBond,
  ) {
    const attachmentPointName =
      monomerAtomBond.monomer.getAttachmentPointByBond(monomerAtomBond);

    if (attachmentPointName) {
      monomerAtomBond.monomer.unsetBond(attachmentPointName);
    }
    this.monomerToAtomBonds.delete(monomerAtomBond.id);
    monomerAtomBond.atom.deleteBond(monomerAtomBond.id);
    return monomerAtomBond;
  }

  public deleteMonomerToAtomBond(monomerAtomBond: MonomerToAtomBond) {
    const command = new Command();

    command.addOperation(
      new MonomerToAtomBondDeleteOperation(
        monomerAtomBond,
        this.deleteMonomerToAtomBondChangeModel.bind(this, monomerAtomBond),
        this.addMonomerToAtomBondChangeModel.bind(
          this,
          monomerAtomBond.monomer,
          monomerAtomBond.atom,
          monomerAtomBond.monomer.getAttachmentPointByBond(
            monomerAtomBond,
          ) as AttachmentPointName,
        ),
      ),
    );

    return command;
  }

  public addMonomerToAtomBond(
    monomer: BaseMonomer,
    atom: Atom,
    attachmentPoint: AttachmentPointName,
  ) {
    const command = new Command();
    const monomerAddToAtomBondOperation = new MonomerToAtomBondAddOperation(
      this.addMonomerToAtomBondChangeModel.bind(
        this,
        monomer,
        atom,
        attachmentPoint,
      ),
      this.deleteMonomerToAtomBondChangeModel.bind(this),
    );

    command.addOperation(monomerAddToAtomBondOperation);

    return command;
  }

  private static antisenseChainBasesMap(isDnaAntisense: boolean) {
    const antisenseMap = {
      [RnaDnaNaturalAnaloguesEnum.ADENINE]: RnaDnaNaturalAnaloguesEnum.URACIL,
      [RnaDnaNaturalAnaloguesEnum.CYTOSINE]: RnaDnaNaturalAnaloguesEnum.GUANINE,
      [RnaDnaNaturalAnaloguesEnum.GUANINE]: RnaDnaNaturalAnaloguesEnum.CYTOSINE,
      [RnaDnaNaturalAnaloguesEnum.THYMINE]: RnaDnaNaturalAnaloguesEnum.ADENINE,
      [RnaDnaNaturalAnaloguesEnum.URACIL]: RnaDnaNaturalAnaloguesEnum.ADENINE,
      [StandardAmbiguousRnaBase.N]: StandardAmbiguousRnaBase.N,
      [StandardAmbiguousRnaBase.B]: StandardAmbiguousRnaBase.V,
      [StandardAmbiguousRnaBase.D]: StandardAmbiguousRnaBase.H,
      [StandardAmbiguousRnaBase.H]: StandardAmbiguousRnaBase.D,
      [StandardAmbiguousRnaBase.K]: StandardAmbiguousRnaBase.M,
      [StandardAmbiguousRnaBase.W]: StandardAmbiguousRnaBase.W,
      [StandardAmbiguousRnaBase.Y]: StandardAmbiguousRnaBase.R,
      [StandardAmbiguousRnaBase.M]: StandardAmbiguousRnaBase.K,
      [StandardAmbiguousRnaBase.R]: StandardAmbiguousRnaBase.Y,
      [StandardAmbiguousRnaBase.S]: StandardAmbiguousRnaBase.S,
      [StandardAmbiguousRnaBase.V]: StandardAmbiguousRnaBase.B,
    };
    if (isDnaAntisense) {
      antisenseMap[RnaDnaNaturalAnaloguesEnum.ADENINE] =
        RnaDnaNaturalAnaloguesEnum.THYMINE;
    }

    return antisenseMap;
  }

  public markMonomerAsAntisense(monomer: BaseMonomer) {
    const command = new Command();

    command.merge(
      this.modifyMonomerItem(monomer, {
        ...monomer.monomerItem,
        isSense: false,
        isAntisense: true,
      }),
    );

    return command;
  }

  public markMonomerAsSense(monomer: BaseMonomer) {
    const command = new Command();

    command.merge(
      this.modifyMonomerItem(monomer, {
        ...monomer.monomerItem,
        isSense: true,
        isAntisense: false,
      }),
    );

    return command;
  }

  public recalculateAntisenseChains(shouldRecalculateOldAntisense = true) {
    const command = new Command();
    const chainsCollection = ChainsCollection.fromMonomers([
      ...this.monomers.values(),
    ]);
    const handledChains = new Set<Chain>();

    if (shouldRecalculateOldAntisense) {
      this.monomers.forEach((monomer) => {
        command.merge(
          this.modifyMonomerItem(monomer, {
            ...monomer.monomerItem,
            isAntisense: false,
            isSense: false,
          }),
        );
      });
      this.antisenseMonomerToSenseChain = new Map();
    }

    chainsCollection.chains.forEach((chain) => {
      if (handledChains.has(chain)) {
        return;
      }

      if (!shouldRecalculateOldAntisense) {
        const isAntisenseChain = chain.monomers.some(
          (monomer) => monomer.monomerItem.isAntisense,
        );
        const isSenseChain = chain.monomers.some(
          (monomer) => monomer.monomerItem.isSense,
        );

        if (isSenseChain) {
          chain.monomers.forEach((monomer) => {
            command.merge(this.markMonomerAsSense(monomer));
          });

          return;
        }

        if (isAntisenseChain) {
          chain.monomers.forEach((monomer) => {
            command.merge(this.markMonomerAsAntisense(monomer));
          });

          return;
        }
      }

      let senseChain: GrouppedChain;
      const chainsToCheck =
        chainsCollection.getAllChainsWithConnectionInBlock(chain);

      const chainToMonomers = new Map<GrouppedChain, BaseMonomer[]>();

      chainsToCheck.forEach((chainToCheck) => {
        chainToMonomers.set(chainToCheck, chainToCheck.chain.monomers);
      });

      const largestChainsMonomersAmount = Math.max(
        ...[...chainToMonomers.values()].map((monomers) =>
          getAntisenseSizeWeight(monomers),
        ),
      );

      const largestChains = [...chainToMonomers.entries()].filter(
        ([, monomers]) =>
          getAntisenseSizeWeight(monomers) === largestChainsMonomersAmount,
      );

      if (largestChains.length === 1) {
        senseChain = largestChains[0][0];
      } else {
        const chainsToCenters = new Map<GrouppedChain, Vec2>();
        const chainsToComplimentaryChainsAmount = new Map<
          GrouppedChain,
          number
        >();

        largestChains.forEach(([chainToCheck]) => {
          const complimentayChains =
            chainsCollection.getComplimentaryChainsWithData(chainToCheck.chain);

          chainsToComplimentaryChainsAmount.set(
            chainToCheck,
            complimentayChains.length,
          );
        });

        largestChains.forEach(([chainToCheck, monomers]) => {
          const chainBbox = getStructureBbox(monomers);

          chainsToCenters.set(
            chainToCheck,
            new Vec2(
              chainBbox.left + chainBbox.width / 2,
              chainBbox.top + chainBbox.height / 2,
            ),
          );
        });

        const chainsToCenterArray = [...chainsToCenters.entries()];
        const chainWithLowestCenter = chainsToCenterArray.reduce(
          ([previousChain, previousChainCenter], [chainToCheck, center]) => {
            return center.y < previousChainCenter.y
              ? [chainToCheck, center]
              : [previousChain, previousChainCenter];
          },
          chainsToCenterArray[0],
        );
        const chainsToComplimentaryChainsAmountArray = [
          ...chainsToComplimentaryChainsAmount.entries(),
        ];
        const chainWithMoreComplimentaryChains =
          chainsToComplimentaryChainsAmountArray.reduce(
            (
              [previousChain, previousChainComplimentaryChainsAmount],
              [chainToCheck, complimentaryChainsAmount],
            ) => {
              return complimentaryChainsAmount >
                previousChainComplimentaryChainsAmount
                ? [chainToCheck, complimentaryChainsAmount]
                : [previousChain, previousChainComplimentaryChainsAmount];
            },
            chainsToComplimentaryChainsAmountArray[0],
          );

        senseChain =
          chainsToComplimentaryChainsAmount.size === 1
            ? chainWithMoreComplimentaryChains[0]
            : chainWithLowestCenter[0];
      }

      const { group: senseGroup } = senseChain;

      chainsToCheck.forEach(({ chain, group }) => {
        handledChains.add(chain);
        if (group === senseGroup) {
          chain.monomers.forEach((monomer) => {
            command.merge(this.markMonomerAsSense(monomer));
          });
        } else {
          chain.monomers.forEach((monomer) => {
            command.merge(this.markMonomerAsAntisense(monomer));
            this.antisenseMonomerToSenseChain.set(monomer, senseChain.chain);
          });
        }
      });
    });

    return command;
  }

  public get hasAntisenseChains() {
    return [...this.monomers.values()].some(
      (monomer) => monomer.monomerItem.isAntisense,
    );
  }

  public static getAntisenseBaseLabel(
    rnaBaseMonomerOrLabel: RNABase | AmbiguousMonomer | string,
    isDnaAntisense: boolean,
  ) {
    let baseLabelKey: string;

    if (typeof rnaBaseMonomerOrLabel === 'string') {
      baseLabelKey = rnaBaseMonomerOrLabel;
    } else if (rnaBaseMonomerOrLabel instanceof AmbiguousMonomer) {
      baseLabelKey = rnaBaseMonomerOrLabel.monomerItem.label;
    } else {
      baseLabelKey =
        rnaBaseMonomerOrLabel.monomerItem.props.MonomerNaturalAnalogCode;
    }

    return this.antisenseChainBasesMap(isDnaAntisense)[baseLabelKey];
  }

  private static getAntisenseBaseLabelForNode(
    node: SubChainNode,
    isDnaAntisense: boolean,
  ) {
    // A base already bonded to something besides its sugar cannot pair with
    // an antisense base (requirement 1.2 of #5678)
    if (node instanceof Nucleotide || node instanceof Nucleoside) {
      const { rnaBase } = node;

      return rnaBase.hydrogenBonds.length > 0 ||
        rnaBase.covalentBonds.length > 1
        ? undefined
        : this.getAntisenseBaseLabel(rnaBase, isDnaAntisense);
    }

    if (isUnsplitNucleotideNode(node)) {
      if (node.monomer.hydrogenBonds.length > 0) {
        return undefined;
      }

      const naturalAnalogCode =
        node.monomer.monomerItem.props.MonomerNaturalAnalogCode;

      return SENSE_NATURAL_ANALOGUES.has(naturalAnalogCode)
        ? this.getAntisenseBaseLabel(naturalAnalogCode, isDnaAntisense)
        : undefined;
    }

    return undefined;
  }

  public static createAntisenseNode(
    editor: RnaCanvasHost,
    node: Nucleoside | Nucleotide | MonomerSequenceNode,
    isDnaAntisense: boolean,
  ) {
    const antisenseBaseLabel = this.getAntisenseBaseLabelForNode(
      node,
      isDnaAntisense,
    );

    if (!antisenseBaseLabel) {
      return;
    }
    const sugarName = isDnaAntisense
      ? RNA_DNA_NON_MODIFIED_PART.SUGAR_DNA
      : RNA_DNA_NON_MODIFIED_PART.SUGAR_RNA;
    return Nucleoside.createOnCanvas(
      editor,
      antisenseBaseLabel,
      node.monomer.position.add(new Vec2(0, 3)),
      sugarName,
    );
  }

  public createAntisenseChain(isDnaAntisense: boolean) {
    const selectedMonomers = this.selectedEntities
      .filter(([, drawingEntity]) => drawingEntity instanceof BaseMonomer)
      .map(([, monomer]) => monomer as BaseMonomer);

    return this.createAntisenseChainForMonomers(
      selectedMonomers,
      isDnaAntisense,
    );
  }

  public createAntisenseChainForMonomers(
    monomers: BaseMonomer[],
    isDnaAntisense: boolean,
    options?: { isLiveCanvas?: boolean },
  ) {
    const isLiveCanvas = options?.isLiveCanvas ?? true;
    const editor = provideEditorInstance();
    // Nucleoside.createOnCanvas adds monomers via `editor.drawingEntitiesManager`,
    // not via `this`. On the live canvas those are the same object; for an
    // off-canvas manager they are not, so a host pointed at `this` keeps new
    // antisense monomers off the live canvas.
    const monomerHost: RnaCanvasHost = {
      monomersLibrary: editor.monomersLibrary,
      drawingEntitiesManager: this,
    };
    const command = new Command();
    const includedMonomerIds = new Set(monomers.map((monomer) => monomer.id));
    const isIncluded = (monomer: BaseMonomer) =>
      includedMonomerIds.has(monomer.id);
    const chainsCollection = ChainsCollection.fromMonomers(monomers);
    const chainsForAntisenseCreation = chainsCollection.chains.filter(
      (chain) => {
        return chain.subChains.some((subChain) =>
          subChain.nodes.some(
            (node) =>
              Boolean(
                DrawingEntitiesManager.getAntisenseBaseLabelForNode(
                  node,
                  isDnaAntisense,
                ),
              ) && isIncluded(node.monomer),
          ),
        );
      },
    );
    const selectedPiecesInChains: SubChainNode[][] = [];

    chainsForAntisenseCreation.forEach((chain) => {
      let selectedPiece: SubChainNode[] = [];
      let hasRnaInPiece = false;

      chain.nodes.forEach((node) => {
        const hasSelectedMonomerInNode = node.monomers.some((monomer) =>
          isIncluded(monomer),
        );

        if (hasSelectedMonomerInNode) {
          selectedPiece.push(node);
        } else {
          if (hasRnaInPiece) {
            selectedPiecesInChains.push(selectedPiece);
          }
          selectedPiece = [];
          hasRnaInPiece = false;
        }

        if (
          node instanceof Nucleoside ||
          node instanceof Nucleotide ||
          isUnsplitNucleotideNode(node)
        ) {
          hasRnaInPiece = true;
        }
      });

      if (hasRnaInPiece) {
        selectedPiecesInChains.push(selectedPiece);
      }

      selectedPiece = [];
      hasRnaInPiece = false;
    });

    let lastAddedNode;
    let lastAddedMonomer: BaseMonomer | undefined;

    selectedPiecesInChains.forEach((selectedPiece) => {
      [...selectedPiece].reverse().forEach((nodeToHandle) => {
        const senseNode =
          nodeToHandle instanceof Nucleotide &&
          isIncluded(nodeToHandle.phosphate) &&
          !isIncluded(nodeToHandle.monomer)
            ? new MonomerSequenceNode(nodeToHandle.phosphate)
            : nodeToHandle;

        if (!isIncluded(senseNode.monomer)) {
          lastAddedMonomer = undefined;
          lastAddedNode = undefined;

          return;
        }

        if (
          senseNode instanceof Nucleotide ||
          senseNode instanceof Nucleoside ||
          isUnsplitNucleotideNode(senseNode)
        ) {
          const antisenseNodeCreationResult =
            DrawingEntitiesManager.createAntisenseNode(
              monomerHost,
              senseNode,
              isDnaAntisense,
            );

          if (!antisenseNodeCreationResult) {
            lastAddedNode = undefined;
            lastAddedMonomer = undefined;

            return;
          }

          const { modelChanges: addNucleotideCommand, node: addedNode } =
            antisenseNodeCreationResult;

          command.merge(addNucleotideCommand);

          let addedPhosphate: BaseMonomer | undefined;

          if (
            (senseNode instanceof Nucleotide &&
              isIncluded(senseNode.phosphate)) ||
            isUnsplitNucleotideNode(senseNode)
          ) {
            const phosphateLibraryItem = getRnaPartLibraryItem(
              editor,
              RNA_DNA_NON_MODIFIED_PART.PHOSPHATE,
            );

            if (!phosphateLibraryItem) {
              KetcherLogger.warn(
                'Phosphate is not found in monomers library. Skipping phosphate addition.',
              );

              lastAddedNode = undefined;
              lastAddedMonomer = undefined;

              return;
            }

            const phosphateSeedPosition =
              senseNode instanceof Nucleotide
                ? senseNode.phosphate.position
                : senseNode.monomer.position;

            const monomerAddCommand = this.addMonomer(
              phosphateLibraryItem,
              phosphateSeedPosition.add(new Vec2(0, 3)),
            );
            addedPhosphate = monomerAddCommand.operations[0]
              .monomer as BaseMonomer;

            command.merge(monomerAddCommand);
            command.merge(
              this.createPolymerBond(
                addedPhosphate,
                addedNode.firstMonomerInNode,
                AttachmentPointName.R2,
                AttachmentPointName.R1,
              ),
            );
          }

          if (lastAddedNode) {
            command.merge(
              this.createPolymerBond(
                lastAddedMonomer || lastAddedNode.lastMonomerInNode,
                addedPhosphate || addedNode.firstMonomerInNode,
                AttachmentPointName.R2,
                AttachmentPointName.R1,
              ),
            );
          }

          const senseMonomerForHydrogenBond =
            senseNode instanceof Nucleotide || senseNode instanceof Nucleoside
              ? senseNode.rnaBase
              : senseNode.monomer;

          command.merge(
            this.createPolymerBond(
              senseMonomerForHydrogenBond,
              addedNode.rnaBase,
              AttachmentPointName.HYDROGEN,
              AttachmentPointName.HYDROGEN,
              MACROMOLECULES_BOND_TYPES.HYDROGEN,
            ),
          );

          lastAddedMonomer = undefined;
          lastAddedNode = addedNode;
        } else {
          lastAddedMonomer =
            lastAddedMonomer || lastAddedNode?.lastMonomerInNode;

          [...senseNode.monomers].reverse().forEach((monomer) => {
            if (!isIncluded(monomer)) {
              lastAddedMonomer = undefined;
              lastAddedNode = undefined;

              return;
            }

            if (!monomer.hasAttachmentPoint(AttachmentPointName.R2)) {
              editor.events.error.dispatch(
                `Monomer ${monomer.label} does not have attachment point R2. Antisense was not created for this monomer.`,
              );

              return;
            }

            if (
              lastAddedMonomer &&
              !lastAddedMonomer.hasAttachmentPoint(AttachmentPointName.R1)
            ) {
              editor.events.error.dispatch(
                `Monomer ${lastAddedMonomer.label} does not have attachment point R1. Antisense was not created for this monomer.`,
              );

              return;
            }

            const isModifiedPhosphate =
              monomer instanceof Phosphate && monomer.isModification;
            const isAmbiguousMonomer = monomer instanceof AmbiguousMonomer;
            const isAmbiguousPhosphateMonomer =
              isAmbiguousMonomer &&
              monomer.monomerClass === KetMonomerClass.Phosphate;
            // AmbiguousMonomer.monomerItem lacks the `monomers` field needed to recreate it, so fall back to variantMonomerItem
            let antisenseMonomerItem: MonomerOrAmbiguousType =
              isAmbiguousMonomer
                ? monomer.variantMonomerItem
                : monomer.monomerItem;

            if (isModifiedPhosphate || isAmbiguousPhosphateMonomer) {
              const nonModifiedPhosphateItem = getRnaPartLibraryItem(
                editor,
                RNA_DNA_NON_MODIFIED_PART.PHOSPHATE,
              );

              if (nonModifiedPhosphateItem) {
                antisenseMonomerItem = nonModifiedPhosphateItem;
              }
            }
            const monomerAddCommand = this.addMonomer(
              antisenseMonomerItem,
              monomer.position.add(new Vec2(0, 4.25)),
            );
            const addedMonomer = monomerAddCommand.operations[0]
              .monomer as BaseMonomer;

            command.merge(monomerAddCommand);

            if (lastAddedMonomer) {
              command.merge(
                this.createPolymerBond(
                  lastAddedMonomer,
                  addedMonomer,
                  AttachmentPointName.R2,
                  AttachmentPointName.R1,
                ),
              );
            }

            lastAddedNode = senseNode;
            lastAddedMonomer = addedMonomer;
          });
        }
      });
      lastAddedNode = undefined;
      lastAddedMonomer = undefined;
    });

    command.merge(this.applySnakeLayout(isLiveCanvas, true));

    if (isLiveCanvas && editor.mode.modeName === 'sequence-layout-mode') {
      command.addOperation(new ReinitializeModeOperation());
    }

    command.setUndoOperationsByPriority();

    return command;
  }

  public get monomersArray() {
    return [...this.monomers.values()];
  }

  public get polymerBondsArray() {
    return [...this.polymerBonds.values()];
  }

  public get molecules() {
    return this.monomersArray.filter((monomer) => {
      return (
        monomer.monomerItem.props.isMicromoleculeFragment &&
        !isMonomerSgroupWithAttachmentPoints(monomer)
      );
    });
  }

  private checkBondForOverlapsByMonomers(
    polymerBond: PolymerBond,
    monomers?: BaseMonomer[],
  ) {
    const editor = provideEditorInstance();
    if (!editor || editor.mode.modeName === 'sequence-layout-mode') {
      return false;
    }

    const secondMonomer = polymerBond.secondMonomer;
    if (!secondMonomer) {
      return false;
    }

    if (!polymerBond.isHorizontal && !polymerBond.isVertical) {
      return false;
    }

    const monomersToUse = monomers ?? this.monomersArray;
    // Skip processing for large structures for now as in worst case its has O(n^2) complexity and may freeze the app
    // Further optimization might be needed to allow that
    if (monomersToUse.length > 500) {
      return false;
    }

    const previousOverlap = this.bondsMonomersOverlaps.get(polymerBond.id);
    const monomersToUseWithPreviousOverlap = previousOverlap
      ? [previousOverlap, ...monomersToUse]
      : monomersToUse;

    const overlappingMonomer = monomersToUseWithPreviousOverlap.find(
      (monomer) => {
        if (
          monomer.id === polymerBond.firstMonomer.id ||
          monomer.id === secondMonomer.id
        ) {
          return false;
        }

        const distanceFromMonomerToLine =
          monomer.center.calculateDistanceToLine([
            polymerBond.firstMonomer.center,
            secondMonomer.center,
          ]);

        return distanceFromMonomerToLine < HalfMonomerSize;
      },
    );

    if (overlappingMonomer) {
      this.bondsMonomersOverlaps.set(polymerBond.id, overlappingMonomer);
    }

    return Boolean(overlappingMonomer);
  }

  public detectBondsOverlappedByMonomers(
    polymerBonds?: Array<PolymerBond | HydrogenBond>,
  ) {
    const bondsToCheck = polymerBonds ?? this.polymerBondsArray;
    bondsToCheck.forEach((polymerBond) => {
      polymerBond.isOverlappedByMonomer =
        this.checkBondForOverlapsByMonomers(polymerBond);
    });
  }

  private deleteRxnArrowModelChange(rxnArrow: RxnArrow) {
    this.rxnArrows.delete(rxnArrow.id);
  }

  private addRxnArrowModelChange(
    type: RxnArrowMode,
    position: [Vec2, Vec2],
    height?: number,
    initiallySelected?: initiallySelectedType,
    arrowId?: number,
    _arrow?: RxnArrow,
  ) {
    if (_arrow) {
      this.ensureArrowId(_arrow);
      this.rxnArrows.set(_arrow.id, _arrow);

      return _arrow;
    }

    const rxnArrow = new RxnArrow(
      type,
      position,
      height,
      DrawingEntitiesManager.normalizeInitiallySelected(initiallySelected),
    );
    rxnArrow.arrowId = arrowId;
    this.ensureArrowId(rxnArrow);

    this.rxnArrows.set(rxnArrow.id, rxnArrow);

    return rxnArrow;
  }

  public addRxnArrow(
    type: RxnArrowMode,
    position: [Vec2, Vec2],
    height?: number,
    initiallySelected?: initiallySelectedType,
    arrowId?: number,
  ) {
    const command = new Command();
    const operation = new RxnArrowAddOperation(
      (arrow?: RxnArrow) =>
        this.addRxnArrowModelChange(
          type,
          position,
          height,
          initiallySelected,
          arrowId,
          arrow,
        ),
      this.deleteRxnArrowModelChange.bind(this),
    );

    command.addOperation(operation);

    return command;
  }

  public deleteRxnArrow(rxnArrow: RxnArrow) {
    const command = new Command();
    const operation = new RxnArrowDeleteOperation(
      rxnArrow,
      this.deleteRxnArrowModelChange.bind(this),
      (arrow: RxnArrow) =>
        this.addRxnArrowModelChange(
          rxnArrow.type,
          rxnArrow.startEndPosition,
          rxnArrow.height,
          rxnArrow.initiallySelected,
          rxnArrow.arrowId,
          arrow,
        ),
    );

    command.addOperation(operation);

    return command;
  }

  private deleteMultitailArrowModelChange(multitailArrow: MultitailArrow) {
    this.multitailArrows.delete(multitailArrow.id);
  }

  private addMultitailArrowArrowModelChange(
    multitailArrowKetNode: KetFileNode<KetFileMultitailArrowNode>,
    arrowId?: number,
    _arrow?: MultitailArrow,
  ) {
    if (_arrow) {
      this.ensureArrowId(_arrow);
      this.multitailArrows.set(_arrow.id, _arrow);

      return _arrow;
    }

    const multitailArrow = MultitailArrow.fromKet(multitailArrowKetNode);
    multitailArrow.arrowId = arrowId;
    this.ensureArrowId(multitailArrow);

    this.multitailArrows.set(multitailArrow.id, multitailArrow);

    return multitailArrow;
  }

  public addMultitailArrow(
    multitailArrowKetNode: KetFileNode<KetFileMultitailArrowNode>,
    arrowId?: number,
  ) {
    const command = new Command();
    const operation = new MultitailArrowAddOperation(
      (arrow?: MultitailArrow) =>
        this.addMultitailArrowArrowModelChange(
          multitailArrowKetNode,
          arrowId,
          arrow,
        ),
      this.deleteMultitailArrowModelChange.bind(this),
    );

    command.addOperation(operation);

    return command;
  }

  public deleteMultitailArrow(multitailArrow: MultitailArrow) {
    const command = new Command();
    const operation = new MultitailArrowDeleteOperation(
      multitailArrow,
      this.deleteMultitailArrowModelChange.bind(this),
      (arrow: MultitailArrow) =>
        this.addMultitailArrowArrowModelChange(
          multitailArrow.toKetNode(),
          multitailArrow.arrowId,
          arrow,
        ),
    );

    command.addOperation(operation);

    return command;
  }

  private deleteRxnPlusModelChange(rxnPlus: RxnPlus) {
    this.rxnPluses.delete(rxnPlus.id);
  }

  private addRxnPlusModelChange(
    position: Vec2,
    initiallySelected?: initiallySelectedType,
    _rxnPlus?: RxnPlus,
  ) {
    if (_rxnPlus) {
      this.rxnPluses.set(_rxnPlus.id, _rxnPlus);

      return _rxnPlus;
    }

    const rxnPlus = new RxnPlus(
      position,
      DrawingEntitiesManager.normalizeInitiallySelected(initiallySelected),
    );

    this.rxnPluses.set(rxnPlus.id, rxnPlus);

    return rxnPlus;
  }

  public addRxnPlus(position: Vec2, initiallySelected?: initiallySelectedType) {
    const command = new Command();
    const operation = new RxnPlusAddOperation(
      this.addRxnPlusModelChange.bind(this, position, initiallySelected),
      this.deleteRxnPlusModelChange.bind(this),
    );

    command.addOperation(operation);

    return command;
  }

  public deleteRxnPlus(rxnPlus: RxnPlus) {
    const command = new Command();
    const operation = new RxnPlusDeleteOperation(
      rxnPlus,
      this.deleteRxnPlusModelChange.bind(this),
      this.addRxnPlusModelChange.bind(
        this,
        rxnPlus.position,
        rxnPlus.initiallySelected,
      ),
    );

    command.addOperation(operation);

    return command;
  }

  private deleteSimpleObjectModelChange(simpleObject: SimpleObject) {
    this.simpleObjects.delete(simpleObject.id);
  }

  private addSimpleObjectModelChange(
    mode: SimpleObjectMode,
    pos: [Vec2, Vec2],
    initiallySelected?: initiallySelectedType,
    _simpleObject?: SimpleObject,
  ) {
    if (_simpleObject) {
      this.simpleObjects.set(_simpleObject.id, _simpleObject);

      return _simpleObject;
    }

    const simpleObject = new SimpleObject(
      mode,
      [new Vec2(pos[0]), new Vec2(pos[1])],
      DrawingEntitiesManager.normalizeInitiallySelected(initiallySelected),
    );

    this.simpleObjects.set(simpleObject.id, simpleObject);

    return simpleObject;
  }

  public addSimpleObject(
    mode: SimpleObjectMode,
    pos: [Vec2, Vec2],
    initiallySelected?: initiallySelectedType,
  ) {
    const command = new Command();
    const operation = new SimpleObjectAddOperation(
      this.addSimpleObjectModelChange.bind(this, mode, pos, initiallySelected),
      this.deleteSimpleObjectModelChange.bind(this),
    );

    command.addOperation(operation);

    return command;
  }

  public deleteSimpleObject(simpleObject: SimpleObject) {
    const command = new Command();
    const operation = new SimpleObjectDeleteOperation(
      simpleObject,
      this.deleteSimpleObjectModelChange.bind(this),
      (deletedSimpleObject: SimpleObject) =>
        this.addSimpleObjectModelChange(
          deletedSimpleObject.mode,
          deletedSimpleObject.pos,
          deletedSimpleObject.initiallySelected,
          deletedSimpleObject,
        ),
    );

    command.addOperation(operation);

    return command;
  }

  private deleteImageModelChange(image: Image) {
    this.images.delete(image.id);
  }

  private addImageModelChange(
    bitmap: string,
    pos: [Vec2, Vec2],
    initiallySelected?: initiallySelectedType,
    _image?: Image,
  ) {
    if (_image) {
      this.images.set(_image.id, _image);

      return _image;
    }

    const image = new Image(
      bitmap,
      [new Vec2(pos[0]), new Vec2(pos[1])],
      DrawingEntitiesManager.normalizeInitiallySelected(initiallySelected),
    );

    this.images.set(image.id, image);

    return image;
  }

  public addImage(
    bitmap: string,
    pos: [Vec2, Vec2],
    initiallySelected?: initiallySelectedType,
  ) {
    const command = new Command();

    command.addOperation(
      new ImageAddOperation(
        this.addImageModelChange.bind(this, bitmap, pos, initiallySelected),
        this.deleteImageModelChange.bind(this),
      ),
    );

    return command;
  }

  public deleteImage(image: Image) {
    const command = new Command();

    command.addOperation(
      new ImageDeleteOperation(
        image,
        this.deleteImageModelChange.bind(this),
        (deletedImage: Image) =>
          this.addImageModelChange(
            deletedImage.bitmap,
            deletedImage.pos,
            deletedImage.initiallySelected,
            deletedImage,
          ),
      ),
    );

    return command;
  }

  private deleteTextModelChange(text: Text) {
    this.texts.delete(text.id);
  }

  private addTextModelChange(
    content: string,
    position: Vec2,
    initiallySelected?: initiallySelectedType,
    pos: Vec2[] = [],
    _text?: Text,
  ) {
    if (_text) {
      this.texts.set(_text.id, _text);

      return _text;
    }

    const text = new Text(
      content,
      position,
      DrawingEntitiesManager.normalizeInitiallySelected(initiallySelected),
    );

    text.setPos(pos.map((point) => new Vec2(point)));
    this.texts.set(text.id, text);

    return text;
  }

  public addText(
    content: string,
    position: Vec2,
    initiallySelected?: initiallySelectedType,
    pos: Vec2[] = [],
  ) {
    const command = new Command();

    command.addOperation(
      new TextAddOperation(
        this.addTextModelChange.bind(
          this,
          content,
          position,
          initiallySelected,
          pos,
        ),
        this.deleteTextModelChange.bind(this),
      ),
    );

    return command;
  }

  public deleteText(text: Text) {
    const command = new Command();

    command.addOperation(
      new TextDeleteOperation(
        text,
        this.deleteTextModelChange.bind(this),
        (deletedText: Text) =>
          this.addTextModelChange(
            deletedText.content,
            deletedText.position,
            deletedText.initiallySelected,
            deletedText.pos,
            deletedText,
          ),
      ),
    );

    return command;
  }

  public updateText(text: Text, content: string) {
    const command = new Command();

    command.addOperation(new TextUpdateOperation(text, text.content, content));

    return command;
  }

  private setEntityPositionModelChange(
    entity: ResizableEntity,
    position: [Vec2, Vec2],
  ) {
    entity.pos = [new Vec2(position[0]), new Vec2(position[1])];
  }

  public resizeEntity(
    entity: ResizableEntity,
    nextPosition: [Vec2, Vec2],
    previousPosition: [Vec2, Vec2] = entity.pos,
  ) {
    const command = new Command();

    command.addOperation(
      new ResizeOperation(
        entity,
        [new Vec2(previousPosition[0]), new Vec2(previousPosition[1])],
        [new Vec2(nextPosition[0]), new Vec2(nextPosition[1])],
        this.setEntityPositionModelChange.bind(this),
      ),
    );

    return command;
  }

  public selectAllConnectedEntities(startEntity: DrawingEntity) {
    const command = new Command();
    const process = (entity: DrawingEntity) => {
      entity.selected = true;
      command.merge(this.createDrawingEntitySelectionCommand(entity));
    };

    this.visitAllConnectedEntities(startEntity, process);
    return command;
  }

  private visitAllConnectedEntities(
    startEntity: DrawingEntity,
    process: (entity: DrawingEntity) => void,
  ): void {
    const queue = [startEntity];
    const visited = new Set<number>();

    while (queue.length > 0) {
      const current = queue.shift();

      if (!current || visited.has(current.id)) continue;
      process(current);
      visited.add(current.id);

      if (current instanceof BaseMonomer) {
        queue.push(...current.hydrogenBonds, ...current.bonds);
      } else if (current instanceof HydrogenBond) {
        queue.push(
          current.firstEndEntity,
          ...(current.secondEndEntity ? [current.secondEndEntity] : []),
        );
      } else if (current instanceof PolymerBond) {
        queue.push(current.firstMonomer);
        if (current.secondMonomer) queue.push(current.secondMonomer);
      } else if (current instanceof MonomerToAtomBond) {
        queue.push(current.monomer, current.atom);
      } else if (current instanceof Bond) {
        queue.push(current.firstAtom, current.secondAtom);
      } else if (current instanceof Atom) {
        queue.push(...current.bonds);
      }
    }
  }

  public getConnectedMolecule(
    startEntity: DrawingEntity,
    entitiesToReturn: Array<typeof Atom | typeof Bond> = [Atom, Bond],
  ) {
    const connectedMoleculeMonomers: Array<Atom | Bond> = [];
    const entitiesToReturnSet = new Set(entitiesToReturn);
    const queue = [startEntity];
    const visited = new Set<number>();

    while (queue.length > 0) {
      const current = queue.shift();

      if (!current || visited.has(current.id)) continue;

      visited.add(current.id);

      if (current instanceof Bond) {
        queue.push(current.firstAtom, current.secondAtom);
        if (entitiesToReturnSet.has(Bond)) {
          connectedMoleculeMonomers.push(current);
        }
      } else if (current instanceof Atom) {
        queue.push(...current.bonds);
        if (entitiesToReturnSet.has(Atom)) {
          connectedMoleculeMonomers.push(current);
        }
      }
    }

    return connectedMoleculeMonomers;
  }

  public createRotationHistoryCommand(
    initialPositions: Map<number, Vec2>,
  ): Command {
    const command = new Command();
    const zeroOffset = new Vec2(0, 0);

    [
      ...this.atoms.values(),
      ...this.monomers.values(),
      ...this.rxnArrows.values(),
      ...this.multitailArrows.values(),
      ...this.rxnPluses.values(),
    ].forEach((drawingEntity) => {
      if (
        drawingEntity instanceof BaseMonomer &&
        drawingEntity.monomerItem.props.isMicromoleculeFragment &&
        !isMonomerSgroupWithAttachmentPoints(drawingEntity)
      ) {
        return;
      }

      if (!drawingEntity.selected) {
        return;
      }

      const initialPosition = initialPositions.get(drawingEntity.id);
      if (!initialPosition) {
        return;
      }

      const delta = drawingEntity.position.sub(initialPosition);
      if (delta.length() === 0) {
        return;
      }

      command.merge(
        this.createDrawingEntityMovingCommand(drawingEntity, zeroOffset, delta),
      );
    });

    this.polymerBonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.firstMonomer.selected ||
        drawingEntity.secondMonomer?.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            zeroOffset,
            zeroOffset,
          ),
        );
      }
    });

    this.monomerToAtomBonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.monomer.selected ||
        drawingEntity.atom.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            zeroOffset,
            zeroOffset,
          ),
        );
      }
    });

    this.bonds.forEach((drawingEntity) => {
      if (
        drawingEntity.selected ||
        drawingEntity.firstAtom.selected ||
        drawingEntity.secondAtom.selected
      ) {
        command.merge(
          this.createDrawingEntityMovingCommand(
            drawingEntity,
            zeroOffset,
            zeroOffset,
          ),
        );
      }
    });

    return command;
  }

  private deleteStereoFlagModelChange(stereoFlag: CoreStereoFlag) {
    this.stereoFlags.delete(stereoFlag.id);
  }

  private addStereoFlagModelChange(
    position: Vec2,
    flagType: StereoFlagEnum,
    relatedMonomer: BaseMonomer,
    _stereoFlag?: CoreStereoFlag,
  ) {
    if (_stereoFlag) {
      this.stereoFlags.set(_stereoFlag.id, _stereoFlag);

      return _stereoFlag;
    }

    const stereoFlag = new CoreStereoFlag(position, flagType, relatedMonomer);

    this.stereoFlags.set(stereoFlag.id, stereoFlag);

    return stereoFlag;
  }

  public addStereoFlag(
    position: Vec2,
    flagType: StereoFlagEnum,
    relatedMonomer: BaseMonomer,
  ) {
    const command = new Command();
    const operation = new StereoFlagAddOperation(
      this.addStereoFlagModelChange.bind(
        this,
        position,
        flagType,
        relatedMonomer,
      ),
      this.deleteStereoFlagModelChange.bind(this),
    );

    command.addOperation(operation);

    return command;
  }

  public deleteStereoFlag(stereoFlag: CoreStereoFlag) {
    const command = new Command();
    const operation = new StereoFlagDeleteOperation(
      stereoFlag,
      this.deleteStereoFlagModelChange.bind(this),
      this.addStereoFlagModelChange.bind(
        this,
        stereoFlag.position,
        stereoFlag.flagType,
        stereoFlag.relatedMonomer,
      ),
    );

    command.addOperation(operation);

    return command;
  }

  /**
  Gets the stereo flag associated with a monomer.
  Note: Linear search is acceptable here as stereo flags are rare
  (typically one per fragment with stereo atoms).
  */
  public getStereoFlagForMonomer(
    monomer: BaseMonomer,
  ): CoreStereoFlag | undefined {
    for (const stereoFlag of this.stereoFlags.values()) {
      if (stereoFlag.relatedMonomer === monomer) {
        return stereoFlag;
      }
    }
    return undefined;
  }

  // ---------------------------------------------------------------------------
  // Monomer / Preset replacement (monomer-replacement-drag-drop feature)
  // ---------------------------------------------------------------------------

  /**
  Replaces `oldMonomer` with a new monomer created from `newTemplate` at
  the same canvas position, re-establishing all compatible polymer bonds.

  The entire operation (delete + add + reconnect) is wrapped in a single
  `Command` so undo/redo treats it as one atomic step.

  Returns the command AND the newly added monomer so the caller can
  continue to work with it (e.g. for layout adjustments).
  */
  public replaceMonomer(
    oldMonomer: BaseMonomer,
    newTemplate: MonomerOrAmbiguousType,
  ): { command: Command; newMonomer: BaseMonomer } {
    const command = new Command();
    const position = new Vec2(oldMonomer.position.x, oldMonomer.position.y);

    // 1. Collect all bonds before deleting
    const originalBonds = collectMonomerBonds(oldMonomer);

    // 2. Add new monomer at same position (before deletion so we can pass the
    //    instance to re-establishment below)
    const addCommand = this.addMonomer(newTemplate, position);
    command.merge(addCommand);

    // Retrieve the newly created monomer from the operation
    const monomerAddOp = addCommand.operations[0] as MonomerAddOperation;
    const newMonomer = monomerAddOp.monomer;

    // 3. Compute re-establishment plan
    const plan = computeReestablishableBonds(originalBonds, newMonomer);

    // 4. Delete the old monomer WITHOUT deleting its connected bonds so we can
    //    re-establish them on the new monomer.
    command.merge(
      this.deleteMonomer(oldMonomer, true /* needToDeleteConnectedBonds */),
    );

    // 5. Delete bonds that cannot be re-established on the new monomer
    for (const record of plan.lost) {
      if (
        record.bond instanceof PolymerBond ||
        record.bond instanceof HydrogenBond
      ) {
        command.merge(this.deletePolymerBond(record.bond));
      }
    }

    // 6. Re-establish compatible bonds on the new monomer
    for (const record of plan.reestablishable) {
      if (record.attachmentPointName === ('hydrogen' as AttachmentPointName)) {
        // Hydrogen bonds don't go through named APs; skip AP-based re-establishment
        continue;
      }
      if (record.otherAttachmentPointName === null) continue;

      command.merge(
        this.createPolymerBond(
          newMonomer,
          record.otherEntity,
          record.attachmentPointName,
          record.otherAttachmentPointName,
        ),
      );
    }

    command.setUndoOperationsByPriority();

    return { command, newMonomer };
  }

  /**
  Replaces all components of the RNA preset that contains `oldSugar` with
  components from `newPresetTemplate`, placing the sugar at `sugarPosition`.

  All external inter-preset bonds are re-established where compatible.
  Internal intra-preset bonds are re-created by `addRnaPreset`.

  The entire operation is a single `Command` for atomic undo/redo.

  Returns the command AND the new sugar monomer.
  */
  public replacePreset(
    oldSugar: BaseMonomer,
    newPresetTemplate: IRnaPreset,
    initialSugarPosition: Vec2,
    originalComponentsOverride?: BaseMonomer[],
  ): { command: Command; newSugar?: BaseMonomer } {
    const command = new Command();

    if (!newPresetTemplate.sugar) {
      KetcherLogger.error('New preset template must have a sugar component');

      return { command };
    }

    // Gather the components of the original preset.
    //
    // When the caller already resolved which canvas monomers correspond to the
    // dragged preset (same-geometry preset replacement), it passes them via
    // `originalComponentsOverride` — this is the reliable source because it was
    // computed from the dragged preset's structure (handling left-side
    // phosphates and two-component presets correctly).
    //
    // Otherwise (e.g. preset→single-monomer replacement) `oldSugar` is treated
    // as a single-element "preset" so the monomer gets deleted and its bonds
    // are re-routed to the matching new preset component.
    const originalComponents: BaseMonomer[] =
      originalComponentsOverride && originalComponentsOverride.length > 0
        ? originalComponentsOverride
        : [oldSugar];

    // Collect all bonds BEFORE any deletions.
    // NOTE: PolymerBondDeleteOperation immediately mutates the model in its
    // constructor, so we must snapshot bond state here while the model is
    // still intact.
    //
    // We also build a bond→originalComponent map at snapshot time so that
    // findNewPresetComponentForBond can look up which component owned a bond
    // without re-collecting bonds from already-deleted monomers.
    const allOriginalBonds: ReturnType<typeof collectMonomerBonds> = [];
    const bondToOriginalComponent = new Map<
      ReturnType<typeof collectMonomerBonds>[0]['bond'],
      BaseMonomer
    >();
    for (const component of originalComponents) {
      const componentBonds = collectMonomerBonds(component);
      for (const record of componentBonds) {
        bondToOriginalComponent.set(record.bond, component);
      }
      allOriginalBonds.push(...componentBonds);
    }

    // Separate external bonds (to monomers outside this preset) from
    // internal intra-preset bonds — we need external bonds for re-establishment.
    const externalBonds = allOriginalBonds.filter(
      (record) => !originalComponents.includes(record.otherEntity),
    );

    // Delete old components (without cascade-deleting their bonds here; we
    // handle bonds explicitly below)
    for (const component of originalComponents) {
      command.merge(this.deleteMonomer(component, false));
    }

    // Delete all bonds that were attached to the old preset components.
    // This includes both intra-preset bonds and external chain bonds.
    const uniqueBonds = new Set(allOriginalBonds.map((r) => r.bond));
    for (const bond of uniqueBonds) {
      if (bond instanceof PolymerBond || bond instanceof HydrogenBond) {
        command.merge(this.deletePolymerBond(bond));
      }
    }

    // Compute preset component relative positions
    const { sugarPosition, rnaBasePosition, phosphatePosition } =
      this.computePresetPositions(newPresetTemplate, initialSugarPosition);
    // Add new preset
    const { command: addPresetCommand, monomers: newComponents } =
      this.addRnaPreset({
        sugar: newPresetTemplate.sugar,
        sugarPosition,
        rnaBase: newPresetTemplate.base,
        rnaBasePosition,
        phosphate: newPresetTemplate.phosphate,
        phosphatePosition,
        connections: newPresetTemplate.connections,
      });
    command.merge(addPresetCommand);

    const newSugar = newComponents.find(
      (m) => m instanceof Sugar,
    ) as BaseMonomer;

    // Re-establish external bonds using the pre-collected snapshot.
    // We cannot call mapPresetBonds here because PolymerBondDeleteOperation
    // constructors have already mutated attachmentPointsToBonds on the original
    // monomers, making re-collection return empty results.
    for (const record of externalBonds) {
      if (record.attachmentPointName === ('hydrogen' as AttachmentPointName)) {
        continue;
      }
      if (record.otherAttachmentPointName === null) continue;

      // Find the new component that plays the same structural role as the
      // original component that owned this bond.
      const newComponent = this.findNewPresetComponentForBond(
        record,
        originalComponents,
        newComponents,
        bondToOriginalComponent,
      );
      if (!newComponent) continue;

      // Only re-establish if the AP is free on the new component.
      if (
        !newComponent.isAttachmentPointExistAndFree(record.attachmentPointName)
      ) {
        continue;
      }

      command.merge(
        this.createPolymerBond(
          newComponent,
          record.otherEntity,
          record.attachmentPointName,
          record.otherAttachmentPointName,
        ),
      );
    }

    command.setUndoOperationsByPriority();

    return { command, newSugar: newSugar ?? newComponents[0] };
  }

  /**
  Computes the canvas positions for the base and phosphate components of a
  preset, given the sugar position.

  When the new preset has a left-side (5′) phosphate, `addRnaPreset` will
  internally swap the sugar and phosphate Vec2 arguments so that:
    - the value passed as `_phosphatePosition` becomes the actual sugar position
    - the value passed as `_sugarPosition` becomes the actual phosphate position

  To keep the sugar anchored at `sugarPosition` after the swap we must pass
  the phosphate offset in the **negative X** direction (to the left).  After
  the swap the sugar lands at `sugarPosition` and the phosphate lands at
  `sugarPosition − SnakeLayoutCellWidth` — matching the left-phosphate layout.

  For a right-side (3′) phosphate no swap occurs, so the phosphate is placed
  at `sugarPosition + SnakeLayoutCellWidth` as before.
  */
  private computePresetPositions(
    preset: IRnaPreset,
    initialSugarPosition: Vec2,
  ): {
    sugarPosition: Vec2;
    rnaBasePosition: Vec2 | undefined;
    phosphatePosition: Vec2 | undefined;
  } {
    const baseOffset = Coordinates.canvasToModel(
      new Vec2(0, SnakeLayoutCellWidth),
    );

    const isLeftPhosphate =
      preset.phosphate && getRnaPresetPhosphatePosition(preset) === 'left';
    const phosphateOffset = Coordinates.canvasToModel(
      new Vec2(SnakeLayoutCellWidth, 0),
    );
    const sugarPosition = isLeftPhosphate
      ? initialSugarPosition.sub(phosphateOffset)
      : initialSugarPosition;

    return {
      sugarPosition,
      rnaBasePosition: preset.base ? sugarPosition.add(baseOffset) : undefined,
      phosphatePosition: preset.phosphate
        ? sugarPosition.add(phosphateOffset)
        : undefined,
    };
  }

  /**
  Given a bond record from the original preset and the arrays of original /
  new components, finds the new preset component that should carry the
  re-established bond.

  `bondToOriginalComponent` is a snapshot map built BEFORE any deletions
  so we don't have to re-collect bonds from already-mutated monomers.
  */
  private findNewPresetComponentForBond(
    record: ReturnType<typeof collectMonomerBonds>[0],
    originalComponents: BaseMonomer[],
    newComponents: BaseMonomer[],
    bondToOriginalComponent: Map<
      ReturnType<typeof collectMonomerBonds>[0]['bond'],
      BaseMonomer
    >,
  ): BaseMonomer | undefined {
    // Use the pre-built snapshot map to find which original component owned
    // this bond. Falling back to a linear search of originalComponents avoids
    // stale results that arise when collectMonomerBonds is called on already-
    // deleted monomers (their attachmentPointsToBonds has been mutated).
    const originalComponent =
      bondToOriginalComponent.get(record.bond) ??
      originalComponents.find((c) => {
        const bonds = collectMonomerBonds(c);
        return bonds.some((b) => b.bond === record.bond);
      });

    if (!originalComponent) return undefined;

    if (isSugarOrAmbiguousSugar(originalComponent)) {
      return newComponents.find(isSugarOrAmbiguousSugar);
    }
    if (isRnaBaseOrAmbiguousRnaBase(originalComponent)) {
      return newComponents.find(isRnaBaseOrAmbiguousRnaBase);
    }
    if (isPhosphateOrAmbiguousPhosphate(originalComponent)) {
      return newComponents.find(isPhosphateOrAmbiguousPhosphate);
    }

    // Standalone monomer (not a recognised RNA component type) — route its
    // bonds to the new preset component whose AP is free, using the priority
    // order defined in the spec: sugar > phosphate > base.
    const newSugar = newComponents.find(isSugarOrAmbiguousSugar);
    if (newSugar?.isAttachmentPointExistAndFree(record.attachmentPointName)) {
      return newSugar;
    }
    const newPhosphate = newComponents.find(isPhosphateOrAmbiguousPhosphate);
    if (
      newPhosphate?.isAttachmentPointExistAndFree(record.attachmentPointName)
    ) {
      return newPhosphate;
    }
    const newBase = newComponents.find(isRnaBaseOrAmbiguousRnaBase);
    return newBase?.isAttachmentPointExistAndFree(record.attachmentPointName)
      ? newBase
      : undefined;
  }
}
