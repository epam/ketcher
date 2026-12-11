import { IRnaPreset } from 'components/monomerLibrary/RnaBuilder/types';
import {
  buildRnaPresetConnections,
  IKetTemplateConnection,
  IKetMonomerGroupTemplate,
  monomerFactory,
  MonomerItemType,
  MonomerOrAmbiguousType,
  setMonomerTemplatePrefix,
  KetMonomerClass,
  IRnaLabeledPreset,
  getRnaPresetPhosphatePosition,
  setAmbiguousMonomerTemplatePrefix,
  isAmbiguousMonomerLibraryItem,
  IKetMacromoleculesContent,
  KetSerializer,
  KetTemplateType,
} from 'ketcher-core';
import { getMonomerUniqueKey } from 'state/library';

interface RnaPresetsTemplatesType
  extends
    Pick<IKetMonomerGroupTemplate, 'templates' | 'idtAliases' | 'aliasAxoLabs'>,
    Partial<Pick<IKetMonomerGroupTemplate, 'connections' | 'id'>>,
    Pick<IRnaLabeledPreset, 'default' | 'favorite' | 'name'> {
  connections?: IKetTemplateConnection[];
}

export const getRnaPresetKey = (preset: Pick<IRnaPreset, 'id' | 'name'>) =>
  preset.id ? `id:${preset.id}` : `name:${preset.name}`;

export const getPresets = (
  monomers: ReadonlyArray<MonomerOrAmbiguousType>,
  rnaPresetsTemplates: ReadonlyArray<RnaPresetsTemplatesType>,
  isDefault?: boolean,
  rawLibrary?: IKetMacromoleculesContent | null,
): IRnaPreset[] => {
  const monomerLibraryItemByMonomerIDMap = new Map<
    string,
    MonomerOrAmbiguousType
  >(
    monomers.map((monomer) => {
      let monomerID: string;

      if (isAmbiguousMonomerLibraryItem(monomer)) {
        const ambiguousMonomer = monomer;
        monomerID = setAmbiguousMonomerTemplatePrefix(ambiguousMonomer.id);
      } else {
        const monomerItem = monomer as MonomerItemType;
        monomerID = setMonomerTemplatePrefix(
          monomerItem.props.id || getMonomerUniqueKey(monomerItem),
        );
      }

      return [monomerID, monomer];
    }),
  );
  if (rawLibrary) {
    const serializer = new KetSerializer();
    for (const preset of rnaPresetsTemplates) {
      for (const { $ref } of preset.templates) {
        if (monomerLibraryItemByMonomerIDMap.has($ref)) continue;
        const template = rawLibrary[$ref];
        if (
          template?.type === KetTemplateType.MONOMER_TEMPLATE &&
          'atoms' in template
        ) {
          monomerLibraryItemByMonomerIDMap.set(
            $ref,
            serializer.convertMonomerTemplateToLibraryItem(template),
          );
        }
      }
    }
  }
  return rnaPresetsTemplates
    .filter((rnaPresetsTemplate) => {
      return rnaPresetsTemplate.templates.every((rnaPartsMonomerTemplateRef) =>
        Boolean(
          monomerLibraryItemByMonomerIDMap.get(rnaPartsMonomerTemplateRef.$ref),
        ),
      );
    })
    .map((rnaPresetsTemplate: RnaPresetsTemplatesType): IRnaPreset => {
      const rnaPartsMonomerLibraryItemByMonomerClassMap = new Map<
        KetMonomerClass,
        MonomerItemType
      >(
        rnaPresetsTemplate.templates.map((rnaPartsMonomerTemplateRef) => {
          const monomer = monomerLibraryItemByMonomerIDMap.get(
            rnaPartsMonomerTemplateRef.$ref,
          ) as MonomerItemType;

          const [, , monomerClass] = monomerFactory(monomer);

          return [monomerClass, monomer];
        }),
      );

      // TODO: Do we need to check for existence? Suddenly there is `undefined`.
      const ribose = rnaPartsMonomerLibraryItemByMonomerClassMap.get(
        KetMonomerClass.Sugar,
      ) as MonomerItemType;
      const rnaBase = rnaPartsMonomerLibraryItemByMonomerClassMap.get(
        KetMonomerClass.Base,
      ) as MonomerItemType;
      const phosphate = rnaPartsMonomerLibraryItemByMonomerClassMap.get(
        KetMonomerClass.Phosphate,
      ) as MonomerItemType;

      const connections =
        rnaPresetsTemplate.connections ??
        buildRnaPresetConnections({
          base: rnaBase,
          sugar: ribose,
          phosphate,
        });

      const result: IRnaPreset = {
        ...(rnaPresetsTemplate.id && { id: rnaPresetsTemplate.id }),
        base: rnaBase ? { ...rnaBase, label: rnaBase.label } : undefined,
        name: rnaPresetsTemplate.name,
        phosphate: phosphate
          ? { ...phosphate, label: phosphate.label }
          : undefined,
        connections,
        sugar: ribose ? { ...ribose, label: ribose.label } : undefined,
        phosphatePosition: getRnaPresetPhosphatePosition({
          sugar: ribose,
          phosphate,
          connections,
        }),
        favorite: rnaPresetsTemplate.favorite,
        default: rnaPresetsTemplate.default ?? (isDefault || undefined),
      };

      const presetWithAliases: IRnaPreset = {
        ...result,
        ...(rnaPresetsTemplate.idtAliases && {
          idtAliases: rnaPresetsTemplate.idtAliases,
        }),
        ...(rnaPresetsTemplate.aliasAxoLabs && {
          aliasAxoLabs: rnaPresetsTemplate.aliasAxoLabs,
        }),
      };

      return presetWithAliases;
    });
};
