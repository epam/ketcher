import { scrollToElement } from 'helpers/dom';

export const scrollToSelectedPreset = (
  presetName: string | undefined,
  presetId?: string,
) => {
  scrollToElement(
    presetId
      ? `[data-rna-preset-item-id="${CSS.escape(presetId)}"]`
      : `[data-rna-preset-item-name="${presetName}"]`,
  );
};

export const scrollToSelectedMonomer = (monomerId: string) => {
  scrollToElement(`[data-monomer-item-id="${monomerId}"]`);
};
