import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import type { Atom as MicromoleculesAtom } from 'domain/entities/atom';
import { Bond } from 'domain/entities/bond';
import { FunctionalGroup } from 'domain/entities/functionalGroup';
import { Pile } from 'domain/entities/pile';
import { RxnArrow as MicromoleculesRxnArrow } from 'domain/entities/rxnArrow';
import { MultitailArrow as MicromoleculesMultitailArrow } from 'domain/entities/multitailArrow';
import { RxnPlus as MicromoleculesRxnPlus } from 'domain/entities/rxnPlus';
import { SimpleObject as MicromoleculesSimpleObject } from 'domain/entities/simpleObject';
import { Image as MicromoleculesImage } from 'domain/entities/image';
import { ReImage } from 'application/render/restruct/reImage';
import { Text as MicromoleculesText } from 'domain/entities/text';
import ReText from 'application/render/restruct/retext';
import { SGroup } from 'domain/entities/sgroup';
import { Fragment } from 'domain/entities/fragment';
import { SGroupAttachmentPoint } from 'domain/entities/sGroupAttachmentPoint';
import type { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';
import type { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import {
  type ReStruct,
  ReAtom,
  ReBond,
  ReMultitailArrow,
  ReRxnArrow,
  ReRxnPlus,
  ReSGroup,
  ReSimpleObject,
} from 'application/render/restruct';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';
import { Command } from 'domain/entities/Command';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import { assert } from 'utilities';
import type { AttachmentPointName } from 'domain/types';
import {
  getAttachmentPointLabel,
  getAttachmentPointNumberFromLabel,
} from 'domain/helpers/attachmentPointCalculations';
import { cloneDeepWith, invert, isNumber } from 'lodash';
import type { IKetAttachmentPoint } from 'application/formatters/types/ket';
import type { MonomerToAtomBond } from 'domain/entities/MonomerToAtomBond';
import type { Atom } from 'domain/entities/CoreAtom';
import type { Image } from 'domain/entities/CoreImage';
import type { Text } from 'domain/entities/CoreText';
import type { CoreAtomLabel } from 'domain/constants';
import { isMonomerSgroupWithAttachmentPoints } from '../../utilities/monomers';
import { HydrogenBond } from 'domain/entities/HydrogenBond';
import { MONOMER_CONST } from 'domain/constants/monomers';
import { MACROMOLECULES_BOND_TYPES } from 'domain/constants/bonds';
import { monomerFactory } from 'application/render/renderers/monomerFactory';

export class MacromoleculesConverter {
  public static convertMonomerToMonomerMicromolecule(
    monomer: BaseMonomer,
    struct: Struct,
  ) {
    const monomerMicromolecule = new MonomerMicromolecule(
      SGroup.TYPES.SUP,
      monomer,
    );
    const sgroupId = struct.sgroups.add(monomerMicromolecule);

    monomerMicromolecule.data.name = monomer.monomerItem.label;
    monomerMicromolecule.data.expanded = Boolean(monomer.monomerItem.expanded);
    monomerMicromolecule.id = sgroupId;
    monomerMicromolecule.pp = monomer.position;

    return monomerMicromolecule;
  }

  private static addMonomerAtomToStruct(
    atom: MicromoleculesAtom,
    monomer: BaseMonomer,
    monomerMicromolecule: MonomerMicromolecule,
    struct: Struct,
  ) {
    const atomClone = atom.clone();
    atomClone.pp = monomer.position.add(atom.pp);
    atomClone.sgs = new Pile<number>([monomerMicromolecule.id]);
    atomClone.fragment = -1;
    const atomId = struct.atoms.add(atomClone);
    monomerMicromolecule.atoms.push(atomId);

    return { atomId, atom: atomClone };
  }

  public static convertAttachmentPointNameToNumber(
    attachmentPointName: AttachmentPointName,
  ) {
    return attachmentPointName === 'hydrogen'
      ? 0
      : Number(attachmentPointName?.replace('R', ''));
  }

  public static findAttachmentPointAtom(
    polymerBond: PolymerBond | MonomerToAtomBond,
    monomer: BaseMonomer,
    monomerToAtomIdMap: Map<BaseMonomer, Map<number, number>>,
  ) {
    const attachmentPointName = monomer.getAttachmentPointByBond(polymerBond);

    if (!attachmentPointName) {
      return {
        attachmentAtomId: undefined,
        attachmentPointNumber: undefined,
      };
    }

    const attachmentPointNumber =
      this.convertAttachmentPointNameToNumber(attachmentPointName);
    const attachmentPointIndex =
      attachmentPointName === 'hydrogen'
        ? 0
        : monomer.listOfAttachmentPoints.indexOf(attachmentPointName);
    const attachmentPoint =
      monomer.monomerItem.attachmentPoints?.[attachmentPointIndex];
    const atomIdMap = monomerToAtomIdMap.get(monomer);
    const attachmentPointAtomId =
      monomer instanceof AmbiguousMonomer ? 0 : attachmentPoint?.attachmentAtom;

    return {
      globalAttachmentAtomId:
        isNumber(attachmentPointAtomId) &&
        atomIdMap?.get(attachmentPointAtomId),
      attachmentAtomId:
        isNumber(attachmentPointAtomId) && attachmentPointAtomId,
      attachmentPointNumber,
    };
  }

  public static convertMonomerAttachmentPointsToSGroupAttachmentPoints(
    monomer: BaseMonomer,
    atomIdsMap?: Map<number, number>,
  ) {
    return monomer.listOfAttachmentPoints.map(
      (attachmentPointName, attachmentPointIndex) => {
        const attachmentPointNumber =
          getAttachmentPointNumberFromLabel(attachmentPointName);
        const attachmentPoint = monomer.monomerItem.attachmentPoints?.[
          attachmentPointIndex
        ] as IKetAttachmentPoint;

        return new SGroupAttachmentPoint(
          atomIdsMap
            ? (atomIdsMap.get(attachmentPoint.attachmentAtom) as number)
            : attachmentPoint.attachmentAtom,
          atomIdsMap
            ? atomIdsMap.get(attachmentPoint.leavingGroup?.atoms[0])
            : attachmentPoint.leavingGroup?.atoms[0],
          undefined,
          attachmentPointNumber,
        );
      },
    );
  }

  public static convertImageToStruct(image: Image) {
    const micromoleculeImage = new MicromoleculesImage(
      image.bitmap,
      image.center,
      image.halfSize,
    );

    micromoleculeImage.initiallySelected = image.initiallySelected;

    return micromoleculeImage;
  }

  public static convertTextToStruct(text: Text) {
    return new MicromoleculesText({
      content: text.content,
      position: text.position,
      pos: text.pos,
      initiallySelected: text.initiallySelected,
    });
  }

  public static convertDrawingEntitiesToStruct(
    drawingEntitiesManager: DrawingEntitiesManager,
    struct: Struct,
    reStruct?: ReStruct,
    shouldPreserveSource = false,
  ) {
    const monomerToAtomIdMap = new Map<BaseMonomer, Map<number, number>>();

    drawingEntitiesManager.micromoleculesHiddenEntities.mergeInto(struct);

    if (!shouldPreserveSource) {
      drawingEntitiesManager.clearMicromoleculesHiddenEntities();
    }
    drawingEntitiesManager.monomers.forEach((monomer) => {
      // Preserve atom IDs and explicitly clone Fragment's private stereo state.
      const monomerStruct = shouldPreserveSource
        ? cloneDeepWith(monomer.monomerItem.struct, (entity) =>
            entity instanceof Fragment
              ? entity.clone(new Map(entity.stereoAtoms.map((id) => [id, id])))
              : undefined,
          )
        : monomer.monomerItem.struct;
      const stereoFlag =
        drawingEntitiesManager.getStereoFlagForMonomer(monomer);
      if (stereoFlag) {
        monomerStruct.frags.forEach((fragment) => {
          if (fragment?.enhancedStereoFlag) {
            fragment.stereoFlagPosition = new Vec2(stereoFlag.position);
          }
        });
      }

      if (monomer.monomerItem.props.isMicromoleculeFragment) {
        const atomIdMap = new Map<number, number>();
        monomerStruct.mergeInto(
          struct,
          undefined,
          undefined,
          false,
          false,
          atomIdMap,
        );
        monomerToAtomIdMap.set(monomer, atomIdMap);
      } else {
        const atomIdsMap = new Map<number, number>();
        let convertedMonomer = monomer;
        if (shouldPreserveSource) {
          if (monomer instanceof AmbiguousMonomer) {
            convertedMonomer = new AmbiguousMonomer(
              monomer.variantMonomerItem,
              new Vec2(monomer.position),
            );
          } else {
            const [Monomer] = monomerFactory(monomer.monomerItem);
            convertedMonomer = new Monomer(
              { ...monomer.monomerItem, struct: monomerStruct },
              new Vec2(monomer.position),
            );
          }
        }
        const monomerMicromolecule = this.convertMonomerToMonomerMicromolecule(
          convertedMonomer,
          struct,
        );
        reStruct?.sgroups.set(
          monomerMicromolecule.id,
          new ReSGroup(monomerMicromolecule),
        );
        const monomerAtoms =
          monomer instanceof AmbiguousMonomer
            ? monomer.monomers[0].monomerItem.struct.atoms
            : monomerStruct.atoms;
        const monomerBonds =
          monomer instanceof AmbiguousMonomer
            ? monomer.monomers[0].monomerItem.struct.bonds
            : monomerStruct.bonds;

        monomerAtoms.forEach((oldAtom, oldAtomId) => {
          const { atom, atomId } = this.addMonomerAtomToStruct(
            oldAtom,
            monomer,
            monomerMicromolecule,
            struct,
          );
          atomIdsMap.set(oldAtomId, atomId);
          monomerToAtomIdMap.set(monomer, atomIdsMap);
          reStruct?.atoms.set(atomId, new ReAtom(atom));
        });

        monomerMicromolecule.addAttachmentPoints(
          this.convertMonomerAttachmentPointsToSGroupAttachmentPoints(
            monomer,
            atomIdsMap,
          ) || [],
          false,
        );
        struct.sGroupForest.insert(monomerMicromolecule);
        monomerBonds.forEach((bond) => {
          const bondClone = bond.clone();
          bondClone.begin = atomIdsMap.get(bondClone.begin) as number;
          bondClone.end = atomIdsMap.get(bondClone.end) as number;
          const bondId = struct.bonds.add(bondClone);
          reStruct?.bonds.set(bondId, new ReBond(bondClone));
        });

        struct.functionalGroups.add(new FunctionalGroup(monomerMicromolecule));
      }
    });

    let conversionErrorMessage = '';

    drawingEntitiesManager.polymerBonds.forEach((polymerBond) => {
      assert(polymerBond.secondMonomer);

      if (polymerBond instanceof HydrogenBond) {
        const beginAtom = monomerToAtomIdMap
          .get(polymerBond.firstMonomer)
          ?.values()
          .next().value;
        const endAtom = monomerToAtomIdMap
          .get(polymerBond.secondMonomer)
          ?.values()
          .next().value;

        if (!isNumber(beginAtom) || !isNumber(endAtom)) {
          conversionErrorMessage =
            'There is no atom for provided attachment point. Bond between monomers was not created.';

          return;
        }

        const bond = new Bond({
          type: Bond.PATTERN.TYPE.HYDROGEN,
          begin: beginAtom,
          end: endAtom,
        });
        const bondId = struct.bonds.add(bond);

        reStruct?.bonds.set(bondId, new ReBond(bond));

        return;
      }

      const {
        globalAttachmentAtomId: beginAtom,
        attachmentPointNumber: beginSuperatomAttachmentPointNumber,
      } = this.findAttachmentPointAtom(
        polymerBond,
        polymerBond.firstMonomer,
        monomerToAtomIdMap,
      );
      const {
        globalAttachmentAtomId: endAtom,
        attachmentPointNumber: endSuperatomAttachmentPointNumber,
      } = this.findAttachmentPointAtom(
        polymerBond,
        polymerBond.secondMonomer,
        monomerToAtomIdMap,
      );

      if (!isNumber(beginAtom) || !isNumber(endAtom)) {
        conversionErrorMessage =
          'There is no atom for provided attachment point. Bond between monomers was not created.';

        return;
      }

      const bond = new Bond({
        type:
          polymerBond instanceof HydrogenBond
            ? Bond.PATTERN.TYPE.HYDROGEN
            : Bond.PATTERN.TYPE.SINGLE,
        begin: beginAtom,
        end: endAtom,
        beginSuperatomAttachmentPointNumber,
        endSuperatomAttachmentPointNumber,
      });
      const bondId = struct.bonds.add(bond);
      reStruct?.bonds.set(bondId, new ReBond(bond));
    });

    drawingEntitiesManager.monomerToAtomBonds.forEach((monomerToAtomBond) => {
      const {
        globalAttachmentAtomId: beginAtom,
        attachmentPointNumber: beginSuperatomAttachmentPointNumber,
      } = this.findAttachmentPointAtom(
        monomerToAtomBond,
        monomerToAtomBond.monomer,
        monomerToAtomIdMap,
      );

      const endAtom = monomerToAtomIdMap
        ?.get(monomerToAtomBond.atom.monomer)
        ?.get(monomerToAtomBond.atom.atomIdInMicroMode);

      if (!isNumber(beginAtom) || !isNumber(endAtom)) {
        conversionErrorMessage =
          'There is no atom for provided attachment point. Bond between monomers was not created.';

        return;
      }

      const bond = new Bond({
        type: Bond.PATTERN.TYPE.SINGLE,
        begin: beginAtom,
        end: endAtom,
        beginSuperatomAttachmentPointNumber,
      });
      const bondId = struct.bonds.add(bond);

      reStruct?.bonds.set(bondId, new ReBond(bond));
    });

    drawingEntitiesManager.rxnArrows.forEach((rxnArrow) => {
      const micromoleculeRxnArrow = new MicromoleculesRxnArrow({
        mode: rxnArrow.type,
        pos: [rxnArrow.startPosition, rxnArrow.endPosition],
        height: rxnArrow.height,
        initiallySelected: rxnArrow.initiallySelected,
        arrowId: rxnArrow.arrowId,
      });
      const arrowId = struct.addRxnArrow(micromoleculeRxnArrow);
      reStruct?.rxnArrows.set(arrowId, new ReRxnArrow(micromoleculeRxnArrow));
    });

    drawingEntitiesManager.multitailArrows.forEach((multitailArrow) => {
      const micromoleculeMultitailArrow =
        MicromoleculesMultitailArrow.fromKetNode(multitailArrow.toKetNode());
      micromoleculeMultitailArrow.arrowId = multitailArrow.arrowId;
      const arrowId = struct.addMultitailArrow(micromoleculeMultitailArrow);
      reStruct?.multitailArrows.set(
        arrowId,
        new ReMultitailArrow(micromoleculeMultitailArrow),
      );
    });

    drawingEntitiesManager.rxnPluses.forEach((rxnPlus) => {
      const micromoleculeRxnPlus = new MicromoleculesRxnPlus({
        pp: rxnPlus.position,
        initiallySelected: rxnPlus.initiallySelected,
      });
      const rxnPlusId = struct.rxnPluses.add(micromoleculeRxnPlus);

      reStruct?.rxnPluses.set(rxnPlusId, new ReRxnPlus(micromoleculeRxnPlus));
    });

    drawingEntitiesManager.simpleObjects.forEach((simpleObject) => {
      const micromoleculeSimpleObject = new MicromoleculesSimpleObject({
        mode: simpleObject.mode,
        pos: simpleObject.pos,
        initiallySelected: simpleObject.initiallySelected,
      });
      const simpleObjectId = struct.simpleObjects.add(
        micromoleculeSimpleObject,
      );

      reStruct?.simpleObjects.set(
        simpleObjectId,
        new ReSimpleObject(micromoleculeSimpleObject),
      );
    });

    drawingEntitiesManager.images.forEach((image) => {
      const micromoleculeImage =
        MacromoleculesConverter.convertImageToStruct(image);
      const imageId = struct.images.add(micromoleculeImage);

      reStruct?.images.set(imageId, new ReImage(micromoleculeImage));
    });

    drawingEntitiesManager.texts.forEach((text) => {
      const micromoleculeText =
        MacromoleculesConverter.convertTextToStruct(text);
      const textId = struct.texts.add(micromoleculeText);

      reStruct?.texts.set(textId, new ReText(micromoleculeText));
    });

    struct.findConnectedComponents();
    struct.setImplicitHydrogen();
    struct.setStereoLabelsToAtoms();
    struct.applyStereoBondsToExpandedMonomers();
    struct.markFragments();

    return { struct, reStruct, conversionErrorMessage, monomerToAtomIdMap };
  }

  private static convertMonomerMicromoleculeToMonomer(
    monomerMicromolecule: MonomerMicromolecule,
    drawingEntitiesManager: DrawingEntitiesManager,
    sgroupToMonomer: Map<SGroup, BaseMonomer>,
  ) {
    const command = new Command();
    const monomerAdditionCommand =
      monomerMicromolecule.monomer instanceof AmbiguousMonomer
        ? drawingEntitiesManager.addAmbiguousMonomer(
            {
              ...monomerMicromolecule.monomer.variantMonomerItem,
              seqId: monomerMicromolecule.monomer.monomerItem.seqId,
            },
            monomerMicromolecule.monomer.position,
          )
        : drawingEntitiesManager.addMonomer(
            monomerMicromolecule.monomer.monomerItem,
            monomerMicromolecule.pp as Vec2,
          );
    command.merge(monomerAdditionCommand);
    sgroupToMonomer.set(
      monomerMicromolecule,
      monomerAdditionCommand.operations[0].monomer as BaseMonomer,
    );

    return command;
  }

  private static convertFragmentToChem(
    fragmentNumber: number,
    fragmentStruct: Struct,
    drawingEntitiesManager: DrawingEntitiesManager,
  ) {
    const fragmentBbox = fragmentStruct.getCoordBoundingBox();
    return drawingEntitiesManager.addMonomer(
      {
        struct: fragmentStruct,
        label: 'F' + fragmentNumber,
        colorScheme: undefined,
        favorite: false,
        props: {
          Name: 'F' + fragmentNumber,
          MonomerNaturalAnalogCode: '',
          MonomerName: 'F' + fragmentNumber,
          MonomerType: MONOMER_CONST.CHEM,
          isMicromoleculeFragment: true,
        },
      },
      new Vec2(
        fragmentBbox.max.x - (fragmentBbox.max.x - fragmentBbox.min.x) / 2,
        fragmentBbox.max.y - (fragmentBbox.max.y - fragmentBbox.min.y) / 2,
      ),
    );
  }

  public static getAttachmentPointLabel(atom: MicromoleculesAtom) {
    let attachmentPointLabel = '';
    const atomRglabel = Number(atom.rglabel);
    assert(Number.isInteger(atomRglabel));
    for (let rgi = 0; rgi < 32; rgi++) {
      if (atomRglabel & (1 << rgi)) {
        attachmentPointLabel = 'R' + (rgi + 1).toString();
      }
    }
    return attachmentPointLabel;
  }

  // This method returns array of arrays of fragmentIds grouped by sgroup
  // It needs to serialize/deserialize several molecules grouped by sgroup as a single molecule
  // Fragments linked through any chain of sgroups go into the same group
  public static getFragmentsGroupedBySgroup(struct: Struct) {
    const fragmentIdToSgroups = new Map<number, Set<SGroup>>();
    const isGroupingSgroup = new Map<SGroup, boolean>();
    struct.atoms.forEach((atom) => {
      atom.sgs.forEach((sgroupId) => {
        const sgroup = struct.sgroups.get(sgroupId);
        if (!sgroup) return;
        let isGrouping = isGroupingSgroup.get(sgroup);
        if (isGrouping === undefined) {
          isGrouping = !this.shouldSplitSgroupIntoSeparateFragments(
            sgroup,
            struct,
          );
          isGroupingSgroup.set(sgroup, isGrouping);
        }
        if (!isGrouping) return;
        const fragmentSgroups = fragmentIdToSgroups.get(atom.fragment);
        if (fragmentSgroups) {
          fragmentSgroups.add(sgroup);
        } else {
          fragmentIdToSgroups.set(atom.fragment, new Set([sgroup]));
        }
      });
    });

    const groupedFragments: number[][] = [];
    const groupedFragmentIds = new Set<number>();
    struct.frags.forEach((_fragment, fragmentId) => {
      if (groupedFragmentIds.has(fragmentId)) {
        return;
      }

      const fragmentsGroup = [fragmentId];
      groupedFragmentIds.add(fragmentId);
      for (const groupFragmentId of fragmentsGroup) {
        fragmentIdToSgroups.get(groupFragmentId)?.forEach((sgroup) => {
          sgroup.atoms.forEach((aid) => {
            const atomFragmentId = struct.atoms.get(aid)?.fragment;
            if (
              isNumber(atomFragmentId) &&
              !groupedFragmentIds.has(atomFragmentId)
            ) {
              groupedFragmentIds.add(atomFragmentId);
              fragmentsGroup.push(atomFragmentId);
            }
          });
        });
      }
      groupedFragments.push(fragmentsGroup);
    });

    return groupedFragments;
  }

  private static shouldSplitSgroupIntoSeparateFragments(
    sgroup: SGroup,
    struct: Struct,
  ) {
    const attachmentPointFragmentIds = new Set<number>();

    sgroup.getAttachmentPoints().forEach((attachmentPoint) => {
      const fragmentId = struct.atoms.get(attachmentPoint.atomId)?.fragment;

      if (isNumber(fragmentId)) {
        attachmentPointFragmentIds.add(fragmentId);
      }
    });

    return attachmentPointFragmentIds.size > 1;
  }

  private static clonePartialSgroupsWithAttachmentPoints(
    struct: Struct,
    fragmentStruct: Struct,
    atomIdMap: Map<number, number>,
  ) {
    struct.sgroups.forEach((sgroup) => {
      if (
        !this.shouldSplitSgroupIntoSeparateFragments(sgroup, struct) ||
        sgroup.atoms.every((atomId) => atomIdMap.has(atomId))
      ) {
        return;
      }

      const mappedAtomIds = sgroup.atoms
        .map((atomId) => atomIdMap.get(atomId))
        .filter(isNumber);

      if (mappedAtomIds.length === 0) {
        return;
      }

      const attachmentPoints = sgroup
        .getAttachmentPoints()
        .map((attachmentPoint) => {
          const atomId = atomIdMap.get(attachmentPoint.atomId);

          if (!isNumber(atomId)) {
            return undefined;
          }

          const leaveAtomId = isNumber(attachmentPoint.leaveAtomId)
            ? atomIdMap.get(attachmentPoint.leaveAtomId)
            : attachmentPoint.leaveAtomId;

          return new SGroupAttachmentPoint(
            atomId,
            leaveAtomId,
            attachmentPoint.attachmentId,
            attachmentPoint.attachmentPointNumber,
          );
        })
        .filter(
          (attachmentPoint): attachmentPoint is SGroupAttachmentPoint =>
            attachmentPoint !== undefined,
        );

      if (attachmentPoints.length === 0) {
        return;
      }

      const partialSgroup = new SGroup(sgroup.type);
      Object.keys(sgroup.data).forEach((field) => {
        partialSgroup.data[field] = sgroup.data[field];
      });
      partialSgroup.pp = sgroup.pp ? new Vec2(sgroup.pp) : null;

      const partialSgroupId = fragmentStruct.sgroups.add(partialSgroup);
      partialSgroup.id = partialSgroupId;
      mappedAtomIds.forEach((atomId) => {
        fragmentStruct.atomAddToSGroup(partialSgroupId, atomId);
      });
      partialSgroup.addAttachmentPoints(attachmentPoints);
      fragmentStruct.sGroupForest.insert(partialSgroup);
    });
  }

  public static findAtomByMicromoleculeAtomId(
    drawingEntitiesManager: DrawingEntitiesManager,
    atomId: number,
    monomer?: BaseMonomer,
  ) {
    return [...drawingEntitiesManager.atoms.values()].find(
      (atom) =>
        atom.atomIdInMicroMode === atomId &&
        (!monomer || monomer === atom.monomer),
    );
  }

  public static convertStructToDrawingEntities(
    struct: Struct,
    drawingEntitiesManager: DrawingEntitiesManager,
  ) {
    const sgroupToMonomer = new Map<SGroup, BaseMonomer>();
    const fragmentIdToMonomer = new Map<number, BaseMonomer>();
    const command = new Command();
    struct.sgroups.forEach((sgroup) => {
      if (sgroup instanceof MonomerMicromolecule) {
        command.merge(
          this.convertMonomerMicromoleculeToMonomer(
            sgroup,
            drawingEntitiesManager,
            sgroupToMonomer,
          ),
        );
      }
    });
    const fragments = this.getFragmentsGroupedBySgroup(struct);

    let fragmentNumber = 1;
    const fragmentIdToAtomIdMap = new Map<number, Map<number, number>>();
    const globalAtomIdToMonomerMap = new Map<number, BaseMonomer>();

    fragments.forEach((_fragment) => {
      const atomIdMap = new Map<number, number>();
      const fragmentStruct = struct.getFragmentOnly(_fragment, atomIdMap);
      this.clonePartialSgroupsWithAttachmentPoints(
        struct,
        fragmentStruct,
        atomIdMap,
      );
      const monomerAddCommand = this.convertFragmentToChem(
        fragmentNumber,
        fragmentStruct,
        drawingEntitiesManager,
      );
      const monomer = monomerAddCommand.operations[0].monomer as BaseMonomer;
      const atomIdMapObject = Object.fromEntries(atomIdMap.entries());
      const localAtomIdToGlobalAtomId = invert(atomIdMapObject);
      const atomsMap = new Map<number, Atom>();

      _fragment.forEach((fragmentId) => {
        fragmentIdToMonomer.set(fragmentId, monomer);
        fragmentIdToAtomIdMap.set(fragmentId, atomIdMap);
      });

      command.merge(monomerAddCommand);

      fragmentStruct.sgroups.forEach((sgroup, sgroupId) => {
        command.merge(
          drawingEntitiesManager.addSGroup(sgroup, monomer, sgroupId),
        );
      });

      if (
        monomer.monomerItem.props.isMicromoleculeFragment &&
        !isMonomerSgroupWithAttachmentPoints(monomer)
      ) {
        monomer.monomerItem.struct.atoms.forEach((atom, atomId) => {
          const atomAddCommand = drawingEntitiesManager.addAtom(
            atom.pp,
            monomer,
            atomId,
            atom.label as CoreAtomLabel,
            {
              charge: atom.charge,
              explicitValence: atom.explicitValence,
              isotope: atom.isotope,
              radical: atom.radical,
              alias: atom.alias,
              cip: atom.cip,
              stereoLabel: atom.stereoLabel,
              atomList: atom.atomList,
              ringBondCount: atom.ringBondCount,
              substitutionCount: atom.substitutionCount,
              unsaturatedAtom: atom.unsaturatedAtom,
              hCount: atom.hCount,
              implicitHCount: atom.implicitHCount,
              queryProperties: atom.queryProperties,
              rglabel: atom.rglabel,
            },
          );

          command.merge(atomAddCommand);
          atomsMap.set(atomId, atomAddCommand.operations[0].atom as Atom);
          globalAtomIdToMonomerMap.set(
            Number(localAtomIdToGlobalAtomId[atomId]),
            monomer,
          );
        });

        monomer.monomerItem.struct.bonds.forEach((bond, bondId) => {
          const firstAtom = atomsMap.get(bond.begin);
          const secondAtom = atomsMap.get(bond.end);

          if (!firstAtom || !secondAtom) {
            return;
          }

          command.merge(
            drawingEntitiesManager.addBond(
              firstAtom,
              secondAtom,
              bond.type,
              bond.stereo,
              bondId,
              bond.cip,
            ),
          );
        });

        // Add stereo flag if the fragment has an enhanced stereo flag
        monomer.monomerItem.struct.frags.forEach((fragment) => {
          if (!fragment?.enhancedStereoFlag) {
            return;
          }

          const stereoFlagPosition =
            fragment.stereoFlagPosition ||
            Fragment.getDefaultStereoFlagPosition(
              monomer.monomerItem.struct,
              0,
            );

          if (stereoFlagPosition) {
            command.merge(
              drawingEntitiesManager.addStereoFlag(
                stereoFlagPosition,
                fragment.enhancedStereoFlag,
                monomer,
              ),
            );
          }
        });
      }
      fragmentNumber++;
    });

    const superatomAttachmentPointToBond = new Map<
      SGroupAttachmentPoint,
      Bond
    >();

    struct.bonds.forEach((bond) => {
      const beginAtom = struct.atoms.get(bond.begin);
      const endAtom = struct.atoms.get(bond.end);
      const beginAtomSgroup = struct.getGroupFromAtomId(bond.begin);
      beginAtomSgroup?.getAttachmentPoints();
      const endAtomSgroup = struct.getGroupFromAtomId(bond.end);
      const isConnectionBetweenMonomerAndMolecule =
        (beginAtomSgroup instanceof MonomerMicromolecule &&
          !(endAtomSgroup instanceof MonomerMicromolecule) &&
          !endAtomSgroup?.isSuperatomWithoutLabel) ||
        (endAtomSgroup instanceof MonomerMicromolecule &&
          !(beginAtomSgroup instanceof MonomerMicromolecule) &&
          !beginAtomSgroup?.isSuperatomWithoutLabel);

      if (!isConnectionBetweenMonomerAndMolecule) {
        return;
      }

      const moleculeAtomId =
        beginAtomSgroup instanceof MonomerMicromolecule ? bond.end : bond.begin;
      const moleculeAtom =
        beginAtomSgroup instanceof MonomerMicromolecule ? endAtom : beginAtom;
      const monomerSgroup =
        beginAtomSgroup instanceof MonomerMicromolecule
          ? beginAtomSgroup
          : endAtomSgroup;

      if (!moleculeAtom || !monomerSgroup) {
        return;
      }

      const atomsMap = fragmentIdToAtomIdMap.get(moleculeAtom.fragment);
      const atomIdInMicromolecules = atomsMap?.get(moleculeAtomId);
      const monomer = sgroupToMonomer.get(monomerSgroup);

      if (!monomer || !isNumber(atomIdInMicromolecules)) {
        return;
      }

      const atomToConnect = this.findAtomByMicromoleculeAtomId(
        drawingEntitiesManager,
        atomIdInMicromolecules,
        globalAtomIdToMonomerMap.get(moleculeAtomId),
      );
      const attachmentPointNumber =
        bond.beginSuperatomAttachmentPointNumber ??
        bond.endSuperatomAttachmentPointNumber;

      if (!atomToConnect || !isNumber(attachmentPointNumber)) {
        return;
      }

      command.merge(
        drawingEntitiesManager.addMonomerToAtomBond(
          monomer,
          atomToConnect,
          getAttachmentPointLabel(attachmentPointNumber),
        ),
      );
    });

    struct.bonds.forEach((bond) => {
      const beginAtom = struct.atoms.get(bond.begin);
      const endAtom = struct.atoms.get(bond.end);

      if (!beginAtom || !endAtom) {
        return;
      }

      const beginAtomSgroup = struct.getGroupFromAtomId(bond.begin);
      const beginAtomSgroupAttachmentPoints =
        beginAtomSgroup?.getAttachmentPoints();
      const endAtomSgroup = struct.getGroupFromAtomId(bond.end);
      const endAtomSgroupAttachmentPoints =
        endAtomSgroup?.getAttachmentPoints();
      const beginAtomAttachmentPointNumber = isNumber(
        bond.beginSuperatomAttachmentPointNumber,
      )
        ? bond.beginSuperatomAttachmentPointNumber
        : beginAtomSgroupAttachmentPoints?.findIndex(
            (sgroupAttachmentPoint) =>
              sgroupAttachmentPoint.atomId === bond.begin &&
              !superatomAttachmentPointToBond.has(sgroupAttachmentPoint),
          );
      const beginAtomAttachmentPoint =
        isNumber(beginAtomAttachmentPointNumber) &&
        beginAtomSgroupAttachmentPoints?.find(
          (attachmentPoint) =>
            attachmentPoint.attachmentPointNumber ===
            beginAtomAttachmentPointNumber,
        );
      const endAtomAttachmentPointNumber = isNumber(
        bond.endSuperatomAttachmentPointNumber,
      )
        ? bond.endSuperatomAttachmentPointNumber
        : endAtomSgroupAttachmentPoints?.findIndex(
            (sgroupAttachmentPoint) =>
              sgroupAttachmentPoint.atomId === bond.end &&
              !superatomAttachmentPointToBond.has(sgroupAttachmentPoint),
          );
      const endAtomAttachmentPoint =
        isNumber(endAtomAttachmentPointNumber) &&
        endAtomSgroupAttachmentPoints?.find(
          (attachmentPoint) =>
            attachmentPoint.attachmentPointNumber ===
            endAtomAttachmentPointNumber,
        );

      if (beginAtomAttachmentPoint) {
        superatomAttachmentPointToBond.set(beginAtomAttachmentPoint, bond);
      }
      if (endAtomAttachmentPoint) {
        superatomAttachmentPointToBond.set(endAtomAttachmentPoint, bond);
      }
      if (
        endAtomSgroup === beginAtomSgroup ||
        !beginAtomSgroup ||
        !endAtomSgroup ||
        !isNumber(beginAtomAttachmentPointNumber) ||
        !isNumber(endAtomAttachmentPointNumber) ||
        (!(beginAtomSgroup instanceof MonomerMicromolecule) &&
          !beginAtomSgroup.isSuperatomWithoutLabel) ||
        (!(endAtomSgroup instanceof MonomerMicromolecule) &&
          !endAtomSgroup.isSuperatomWithoutLabel)
      ) {
        return;
      }

      // Here we take monomers from sgroupToMonomer in case of macromolecules structure and
      // from fragmentIdToMonomer in case of micromolecules structure.
      const firstMonomer =
        beginAtomSgroup instanceof MonomerMicromolecule
          ? sgroupToMonomer.get(beginAtomSgroup)
          : fragmentIdToMonomer.get(beginAtom.fragment);
      const secondMonomer =
        endAtomSgroup instanceof MonomerMicromolecule
          ? sgroupToMonomer.get(endAtomSgroup)
          : fragmentIdToMonomer.get(endAtom.fragment);

      assert(firstMonomer);
      assert(secondMonomer);

      command.merge(
        drawingEntitiesManager.createPolymerBond(
          firstMonomer,
          secondMonomer,
          getAttachmentPointLabel(beginAtomAttachmentPointNumber),
          getAttachmentPointLabel(endAtomAttachmentPointNumber),
          bond.type === Bond.PATTERN.TYPE.HYDROGEN
            ? MACROMOLECULES_BOND_TYPES.HYDROGEN
            : MACROMOLECULES_BOND_TYPES.SINGLE,
        ),
      );
    });

    // Arrows and pluses
    struct.rxnArrows.forEach((rxnArrow) => {
      const arrowAddCommand = drawingEntitiesManager.addRxnArrow(
        rxnArrow.mode,
        rxnArrow.pos as [Vec2, Vec2],
        rxnArrow.height,
        rxnArrow.initiallySelected,
        rxnArrow.arrowId,
      );
      command.merge(arrowAddCommand);
    });

    struct.multitailArrows.forEach((multitailArrow) => {
      const arrowAddCommand = drawingEntitiesManager.addMultitailArrow(
        multitailArrow.toKetNode(),
        multitailArrow.arrowId,
      );

      command.merge(arrowAddCommand);
    });

    struct.rxnPluses.forEach((rxnPlus) => {
      const rxnPlusAddCommand = drawingEntitiesManager.addRxnPlus(
        rxnPlus.pp,
        rxnPlus.initiallySelected,
      );

      command.merge(rxnPlusAddCommand);
    });

    struct.simpleObjects.forEach((simpleObject) => {
      command.merge(
        drawingEntitiesManager.addSimpleObject(
          simpleObject.mode,
          [simpleObject.pos[0], simpleObject.pos[1]],
          simpleObject.initiallySelected,
        ),
      );
    });

    struct.images.forEach((image) => {
      command.merge(
        drawingEntitiesManager.addImage(
          image.bitmap,
          [image.getTopLeftPosition(), image.getBottomRightPosition()],
          image.initiallySelected,
        ),
      );
    });

    struct.texts.forEach((text) => {
      command.merge(
        drawingEntitiesManager.addText(
          text.content,
          text.position,
          text.initiallySelected,
          text.pos,
        ),
      );
    });

    // R-group definitions: one macro overlay per R-group number, spanning
    // the union of all its fragments' already-converted member atoms -
    // matching micromolecules mode's ReRGroup, which does the same.
    struct.rgroups.forEach((rgroup, rgroupNumber) => {
      const memberAtoms: Atom[] = [];

      rgroup.frags.forEach((fragmentId) => {
        const atomIdMap = fragmentIdToAtomIdMap.get(fragmentId);
        const fragmentMonomer = fragmentIdToMonomer.get(fragmentId);

        if (!atomIdMap || !fragmentMonomer) {
          return;
        }

        atomIdMap.forEach((localAtomId) => {
          const atom = this.findAtomByMicromoleculeAtomId(
            drawingEntitiesManager,
            localAtomId,
            fragmentMonomer,
          );

          if (atom) {
            memberAtoms.push(atom);
          }
        });
      });

      if (memberAtoms.length === 0) {
        return;
      }

      command.merge(
        drawingEntitiesManager.addRGroup(
          rgroupNumber,
          rgroup.getAttrs(),
          memberAtoms,
        ),
      );
    });

    // R-group attachment points: one macro overlay per micro
    // RGroupAttachmentPoint, tied to its already-converted macro atom.
    struct.rgroupAttachmentPoints.forEach((rgroupAttachmentPoint) => {
      const fragmentId = struct.atoms.get(
        rgroupAttachmentPoint.atomId,
      )?.fragment;

      if (!isNumber(fragmentId)) {
        return;
      }

      const atomIdMap = fragmentIdToAtomIdMap.get(fragmentId);
      const fragmentMonomer = fragmentIdToMonomer.get(fragmentId);
      const localAtomId = atomIdMap?.get(rgroupAttachmentPoint.atomId);

      if (!isNumber(localAtomId) || !fragmentMonomer) {
        return;
      }

      const atom = this.findAtomByMicromoleculeAtomId(
        drawingEntitiesManager,
        localAtomId,
        fragmentMonomer,
      );

      if (!atom) {
        return;
      }

      command.merge(
        drawingEntitiesManager.addRGroupAttachmentPoint(
          atom,
          rgroupAttachmentPoint.type,
        ),
      );
    });

    drawingEntitiesManager.setMicromoleculesHiddenEntities(struct);
    drawingEntitiesManager.detectBondsOverlappedByMonomers();

    return {
      drawingEntitiesManager,
      modelChanges: command,
      fragmentIdToMonomer,
      fragmentIdToAtomIdMap,
    };
  }
}
