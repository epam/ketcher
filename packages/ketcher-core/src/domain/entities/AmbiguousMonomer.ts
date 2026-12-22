import { BaseMonomer } from './BaseMonomer';
import { ChemSubChain } from 'domain/entities/monomer-chains/ChemSubChain';
import type { SubChainNode } from 'domain/entities/monomer-chains/types';
import type { Vec2 } from 'domain/entities/vec2';
import { Struct } from 'domain/entities/struct';
import {
  type ResolvedMonomerClass,
  resolveMonomerClass,
} from 'domain/helpers/resolveMonomerClass';
import {
  KetAmbiguousMonomerTemplateSubType,
  KetMonomerClass,
} from 'application/formatters/types/ket';
import type { IVariantMonomer } from 'domain/entities/types';
import type {
  AmbiguousMonomerType,
  AttachmentPointName,
  MonomerOrAmbiguousType,
} from 'domain/types';
import { PeptideSubChain } from 'domain/entities/monomer-chains/PeptideSubChain';
import { PhosphateSubChain } from 'domain/entities/monomer-chains/PhosphateSubChain';
import { RnaSubChain } from 'domain/entities/monomer-chains/RnaSubChain';
import { Chem } from 'domain/entities/Chem';
import { Peptide } from 'domain/entities/Peptide';
import { Phosphate } from 'domain/entities/Phosphate';
import { Sugar } from 'domain/entities/Sugar';
import { RNABase } from 'domain/entities/RNABase';
import { UnsplitNucleotide } from 'domain/entities/UnsplitNucleotide';
import { isAmbiguousMonomerLibraryItem } from 'domain/helpers/monomers';
import { compareStrings } from 'utilities';

export const DEFAULT_VARIANT_MONOMER_LABEL = '%';

export const MONOMER_CLASS_TO_CONSTRUCTOR = {
  [KetMonomerClass.CHEM]: Chem,
  [KetMonomerClass.AminoAcid]: Peptide,
  [KetMonomerClass.Phosphate]: Phosphate,
  [KetMonomerClass.Sugar]: Sugar,
  [KetMonomerClass.Base]: RNABase,
  [KetMonomerClass.RNA]: UnsplitNucleotide,
};

export interface MonomersLibrarySource {
  readonly monomersLibrary: readonly MonomerOrAmbiguousType[];
}

export class AmbiguousMonomer extends BaseMonomer implements IVariantMonomer {
  // The domain cannot import the editor, so CoreEditor binds itself here.
  private static monomersLibrarySource: MonomersLibrarySource | undefined;

  public static setMonomersLibrarySource(
    source: MonomersLibrarySource | undefined,
  ): void {
    AmbiguousMonomer.monomersLibrarySource = source;
  }

  public static getMonomerClass(monomers: BaseMonomer[]): ResolvedMonomerClass {
    const monomerClass = resolveMonomerClass(monomers[0].monomerItem);

    const hasDifferentMonomerTypes = monomers.some((monomer) => {
      const monomerClassToCompare = resolveMonomerClass(monomer.monomerItem);

      return monomerClass !== monomerClassToCompare;
    });

    return hasDifferentMonomerTypes ? KetMonomerClass.CHEM : monomerClass;
  }

  private static getAttachmentPoints(monomers: BaseMonomer[]) {
    const monomersAttachmentPoints = monomers.map(
      (monomer) => monomer.listOfAttachmentPoints,
    );
    const possibleAttachmentPoints = monomersAttachmentPoints.flat();
    const attachmentPoints = possibleAttachmentPoints.filter(
      (attachmentPointName) => {
        return monomersAttachmentPoints.every((monomerAttachmentPoints) =>
          monomerAttachmentPoints.includes(attachmentPointName),
        );
      },
    );

    return attachmentPoints.map((attachmentPointName) => {
      return {
        label: attachmentPointName,
        leavingGroup: {
          atoms: [],
        },
        attachmentAtom: -1,
      };
    });
  }

  public monomers: BaseMonomer[];
  public monomerClass: KetMonomerClass;
  public subtype: KetAmbiguousMonomerTemplateSubType;
  constructor(
    public variantMonomerItem: AmbiguousMonomerType,
    position?: Vec2,
    shouldGenerateId = true,
  ) {
    const variantMonomerLabel =
      variantMonomerItem.subtype ===
        KetAmbiguousMonomerTemplateSubType.MIXTURE ||
      variantMonomerItem.label?.length > 1
        ? DEFAULT_VARIANT_MONOMER_LABEL
        : variantMonomerItem.label;

    super(
      {
        label: variantMonomerLabel,
        seqId: variantMonomerItem.seqId,
        props: {
          MonomerNaturalAnalogCode: '',
          MonomerName: variantMonomerLabel,
          Name: variantMonomerLabel,
        },
        attachmentPoints: AmbiguousMonomer.getAttachmentPoints(
          variantMonomerItem.monomers,
        ),
        struct: new Struct(),
        isAmbiguous: true,
      },
      position,
      { generateId: shouldGenerateId },
    );
    this.monomers = variantMonomerItem.monomers;
    this.monomerClass = AmbiguousMonomer.getMonomerClass(
      variantMonomerItem.monomers,
    );
    this.subtype = variantMonomerItem.subtype;
  }

  public get monomerCaps() {
    let monomerCaps: Partial<Record<AttachmentPointName, string>> | undefined;

    this.monomers.forEach((monomer) => {
      if (monomer.monomerItem.props.MonomerCaps) {
        if (monomerCaps) {
          for (const [attachmentPointName, label] of Object.entries(
            monomer.monomerItem.props.MonomerCaps,
          )) {
            const existingCap = monomerCaps[attachmentPointName];
            if (
              !Object.hasOwn(monomerCaps, attachmentPointName) ||
              !existingCap
            ) {
              delete monomerCaps[attachmentPointName];
            } else if (existingCap !== label) {
              monomerCaps[attachmentPointName] = '';
            }
          }
        } else {
          monomerCaps = { ...monomer.monomerItem.props.MonomerCaps };
        }
      }
    });

    return monomerCaps;
  }

  // TODO: Optimize that function on ketcher start it iterate only ambigouse monomer instead of whole library
  public get isModification() {
    const ownTemplateIds = this.variantMonomerItem.options
      .map((option) => option.templateId)
      .sort(compareStrings);

    const monomersLibrary =
      AmbiguousMonomer.monomersLibrarySource?.monomersLibrary ?? [];

    const existsInLibrary = monomersLibrary.some((libraryItem) => {
      if (
        !isAmbiguousMonomerLibraryItem(libraryItem) ||
        libraryItem.subtype !== this.subtype
      ) {
        return false;
      }

      const libraryTemplateIds = libraryItem.options
        .map((option) => option.templateId)
        .sort(compareStrings);

      return (
        libraryTemplateIds.length === ownTemplateIds.length &&
        libraryTemplateIds.every((id, index) => id === ownTemplateIds[index])
      );
    });

    return !existsInLibrary;
  }

  public getValidSourcePoint(_secondMonomer?: BaseMonomer) {
    return MONOMER_CLASS_TO_CONSTRUCTOR[
      this.monomerClass
    ].prototype.getValidSourcePoint.call(this, _secondMonomer);
  }

  public getValidTargetPoint(_firstMonomer: BaseMonomer) {
    return MONOMER_CLASS_TO_CONSTRUCTOR[
      this.monomerClass
    ].prototype.getValidTargetPoint.call(this, _firstMonomer);
  }

  public get SubChainConstructor() {
    const monomerClassToSubchainConstructor = {
      [KetMonomerClass.CHEM]: ChemSubChain,
      [KetMonomerClass.AminoAcid]: PeptideSubChain,
      [KetMonomerClass.RNA]: RnaSubChain,
      [KetMonomerClass.DNA]: RnaSubChain,
      [KetMonomerClass.Sugar]: RnaSubChain,
      [KetMonomerClass.Phosphate]: PhosphateSubChain,
      [KetMonomerClass.Base]: ChemSubChain,
    };

    return monomerClassToSubchainConstructor[this.monomerClass] || ChemSubChain;
  }

  public isMonomerTypeDifferentForChaining(monomerToChain: SubChainNode) {
    return MONOMER_CLASS_TO_CONSTRUCTOR[
      this.monomerClass
    ].prototype.isMonomerTypeDifferentForChaining.call(this, monomerToChain);
  }
}
