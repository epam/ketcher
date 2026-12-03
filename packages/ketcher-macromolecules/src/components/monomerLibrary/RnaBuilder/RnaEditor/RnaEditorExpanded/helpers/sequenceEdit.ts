import {
  Entities,
  isAmbiguousMonomerLibraryItem,
  LabeledNodesWithPositionInSequence,
  MonomerOrAmbiguousType,
} from 'ketcher-core';

export const MULTIPLE_MONOMERS_LABEL = '[multiple]';
export const DISABLED_MONOMERS_LABEL = '[disabled]';

const getNucleotideMonomerGroupName = (
  nameSet: Set<string>,
  isBaseModificationBlocked = false,
): string => {
  if (nameSet.size === 0) return '';
  if (nameSet.size === 1) return [...nameSet][0];

  return isBaseModificationBlocked
    ? DISABLED_MONOMERS_LABEL
    : MULTIPLE_MONOMERS_LABEL;
};

export const generateSequenceSelectionGroupNames = (
  labeledNucleotides?: LabeledNodesWithPositionInSequence[],
) => {
  if (!labeledNucleotides?.length) return;

  const namesSets = {
    sugarLabel: new Set<string>(),
    baseLabel: new Set<string>(),
    phosphateLabel: new Set<string>(),
  };

  for (const labeledNucleotide of labeledNucleotides) {
    for (const item of ['sugarLabel', 'baseLabel', 'phosphateLabel']) {
      const label = labeledNucleotide?.[item];
      if (
        label ||
        (!label &&
          labeledNucleotide.type === Entities.Nucleoside &&
          !labeledNucleotide.isNucleosideConnectedAndSelectedWithPhosphate)
      )
        namesSets[item].add(label);
    }
  }

  const isBaseModificationBlocked = labeledNucleotides.some(
    (labeledNucleotide) => labeledNucleotide.isInSelectedAntisensePair,
  );

  return {
    Sugars: getNucleotideMonomerGroupName(namesSets.sugarLabel),
    Bases: getNucleotideMonomerGroupName(
      namesSets.baseLabel,
      isBaseModificationBlocked,
    ),
    Phosphates: getNucleotideMonomerGroupName(namesSets.phosphateLabel),
  };
};

export const generateSequenceSelectionName = (
  labeledNucleoelements: LabeledNodesWithPositionInSequence[],
) => {
  const groupNames = generateSequenceSelectionGroupNames(labeledNucleoelements);

  return `${groupNames?.Sugars}(${groupNames?.Bases})${
    groupNames?.Phosphates ?? ''
  }`;
};

export const applyMonomerToSequenceSelection = (
  sequenceSelection: LabeledNodesWithPositionInSequence[],
  field: string,
  groupItem: MonomerOrAmbiguousType,
  isBaseGroup: boolean,
) =>
  sequenceSelection.map((node) => {
    // Do not set 'phosphateLabel' for Nucleoside if it is connected and selected with Phosphate
    // Do not set 'sugarLabel', 'baseLabel' for Phosphate
    if (
      (node.isNucleosideConnectedAndSelectedWithPhosphate &&
        field === 'phosphateLabel') ||
      (node.type === Entities.Phosphate &&
        (field === 'sugarLabel' || field === 'baseLabel'))
    ) {
      return node;
    }

    const selectedMonomerItem = isAmbiguousMonomerLibraryItem(groupItem)
      ? undefined
      : groupItem;
    return {
      ...node,
      [field]: groupItem.label,
      rnaBaseMonomerItem: isBaseGroup ? groupItem : node.rnaBaseMonomerItem,
      sugarMonomerItem:
        field === 'sugarLabel' ? selectedMonomerItem : node.sugarMonomerItem,
      phosphateMonomerItem:
        field === 'phosphateLabel'
          ? selectedMonomerItem
          : node.phosphateMonomerItem,
    };
  });
