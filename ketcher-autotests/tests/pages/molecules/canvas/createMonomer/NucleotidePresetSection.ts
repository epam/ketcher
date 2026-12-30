import { Locator, Page } from '@playwright/test';
import { NucleotidePresetTab } from './constants/nucleiotidePresetSection/Constants';
import { NucleotideNaturalAnalogue } from '@tests/pages/constants/createMonomerDialog/Constants';
import { selectAtomAndBonds } from './selectAtomAndBonds';

type AliasesSectionLocators = {
  helmAliasEditbox: Locator;
  helmAliasEditboxClearButton: Locator;
};

type PresetTabLocators = {
  nameEditbox: Locator;
  codeLabel: Locator;
};

type BaseTabLocators = {
  maskAsBaseButton: Locator;
  componentHint: Locator;
  codeEditbox: Locator;
  nameEditbox: Locator;
  naturalAnalogueCombobox: Locator;
  aliasesSection: Locator & AliasesSectionLocators;
};

type SugarTabLocators = {
  maskAsSugarButton: Locator;
  componentHint: Locator;
  codeEditbox: Locator;
  nameEditbox: Locator;
  aliasesSection: Locator & AliasesSectionLocators;
};

type PhosphateTabLocators = {
  maskAsPhosphateButton: Locator;
  componentHint: Locator;
  codeEditbox: Locator;
  nameEditbox: Locator;
  aliasesSection: Locator & AliasesSectionLocators;
  positionPicker: Locator;
  fivePrimePositionButton: Locator;
  threePrimePositionButton: Locator;
};

type NucleotidePresetSectionLocators = {
  presetTab: Locator & PresetTabLocators;
  baseTab: Locator & BaseTabLocators;
  sugarTab: Locator & SugarTabLocators;
  phosphateTab: Locator & PhosphateTabLocators;
};

export const NucleotidePresetSection = (page: Page) => {
  const locators: NucleotidePresetSectionLocators = {
    presetTab: Object.assign(page.getByTestId(NucleotidePresetTab.Preset), {
      nameEditbox: page.getByTestId('code-input'),
      codeLabel: page.getByTestId('code-label'),
    }),

    baseTab: Object.assign(page.getByTestId(NucleotidePresetTab.Base), {
      maskAsBaseButton: page.getByTestId('Mark-as-base-button'),
      // The hint has no test id; it is the first div of the wrapper that holds the Mark-as button
      componentHint: page
        .locator('div', { has: page.getByTestId('Mark-as-base-button') })
        .last()
        .locator('div')
        .first(),
      codeEditbox: page.getByTestId('symbol-input'),
      nameEditbox: page.getByTestId('name-input'),
      naturalAnalogueCombobox: page.getByTestId('natural-analogue-picker'),
      aliasesSection: Object.assign(page.getByTestId('aliases-accordion'), {
        helmAliasEditbox: page.getByTestId('helm-alias-input'),
        helmAliasEditboxClearButton: page
          .getByTestId('helm-alias-input')
          .getByTestId('CloseIcon'),
      }),
    }),

    sugarTab: Object.assign(page.getByTestId(NucleotidePresetTab.Sugar), {
      maskAsSugarButton: page.getByTestId('Mark-as-sugar-button'),
      // The hint has no test id; it is the first div of the wrapper that holds the Mark-as button
      componentHint: page
        .locator('div', { has: page.getByTestId('Mark-as-sugar-button') })
        .last()
        .locator('div')
        .first(),
      codeEditbox: page.getByTestId('symbol-input'),
      nameEditbox: page.getByTestId('name-input'),
      aliasesSection: Object.assign(page.getByTestId('aliases-accordion'), {
        helmAliasEditbox: page.getByTestId('helm-alias-input'),
        helmAliasEditboxClearButton: page
          .getByTestId('helm-alias-input')
          .getByTestId('CloseIcon'),
      }),
    }),

    phosphateTab: Object.assign(
      page.getByTestId(NucleotidePresetTab.Phosphate),
      {
        maskAsPhosphateButton: page.getByTestId('Mark-as-phosphate-button'),
        // The hint has no test id; it is the first div of the wrapper that holds the Mark-as button
        componentHint: page
          .locator('div', { has: page.getByTestId('Mark-as-phosphate-button') })
          .last()
          .locator('div')
          .first(),
        codeEditbox: page.getByTestId('symbol-input'),
        nameEditbox: page.getByTestId('name-input'),
        aliasesSection: Object.assign(page.getByTestId('aliases-accordion'), {
          helmAliasEditbox: page.getByTestId('helm-alias-input'),
          helmAliasEditboxClearButton: page
            .getByTestId('helm-alias-input')
            .getByTestId('CloseIcon'),
        }),
        positionPicker: page.getByTestId('phosphate-position-picker'),
        fivePrimePositionButton: page.getByTestId(
          'phosphate-position-5-button',
        ),
        threePrimePositionButton: page.getByTestId(
          'phosphate-position-3-button',
        ),
      },
    ),
  };

  const pageObject = {
    ...locators,

    async setPhosphatePosition(position: '3' | '5') {
      await pageObject.openTab(NucleotidePresetTab.Phosphate);
      await page.getByTestId(`phosphate-position-${position}-button`).click();
    },

    async isTabOpened(tab: NucleotidePresetTab) {
      const tabButton = page.getByTestId(tab);
      const ariaSelected = await tabButton.getAttribute('aria-selected');
      return ariaSelected === 'true';
    },

    async openTab(tab: NucleotidePresetTab) {
      if (await pageObject.isTabOpened(tab)) {
        return;
      }

      const tabButton = page.getByTestId(tab);
      await tabButton.click();
      await tabButton.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          }),
      );
    },

    async openAliasesSection(tab: NucleotidePresetTab) {
      switch (tab) {
        case NucleotidePresetTab.Preset: {
          throw new Error('Preset tab does not have Aliases section');
        }
        case NucleotidePresetTab.Base: {
          if (
            (await locators.baseTab.aliasesSection.getAttribute(
              'aria-expanded',
            )) === 'false'
          ) {
            await locators.baseTab.aliasesSection.click();
          }
          break;
        }
        case NucleotidePresetTab.Sugar: {
          if (
            (await locators.sugarTab.aliasesSection.getAttribute(
              'aria-expanded',
            )) === 'false'
          ) {
            await locators.sugarTab.aliasesSection.click();
          }
          break;
        }
        case NucleotidePresetTab.Phosphate: {
          if (
            (await locators.phosphateTab.aliasesSection.getAttribute(
              'aria-expanded',
            )) === 'false'
          ) {
            await locators.phosphateTab.aliasesSection.click();
          }
          break;
        }
      }
    },

    async setName(value: string) {
      await pageObject.openTab(NucleotidePresetTab.Preset);
      await locators.presetTab.nameEditbox.fill(value);
    },

    async markAsBase() {
      await pageObject.openTab(NucleotidePresetTab.Base);
      await locators.baseTab.maskAsBaseButton.click();
      await page.waitForSelector(
        '[data-testid="Mark-as-base-button"][disabled]',
      );
    },

    async markAsSugar() {
      await pageObject.openTab(NucleotidePresetTab.Sugar);
      await locators.sugarTab.maskAsSugarButton.click();
      await page.waitForSelector(
        '[data-testid="Mark-as-sugar-button"][disabled]',
      );
    },

    async markAsPhosphate() {
      await pageObject.openTab(NucleotidePresetTab.Phosphate);
      await locators.phosphateTab.maskAsPhosphateButton.click();
      await page.waitForSelector(
        '[data-testid="Mark-as-phosphate-button"][disabled]',
      );
    },

    async setupBase(options: {
      atomIds: number[];
      bondIds: number[];
      code?: string;
      name?: string;
      naturalAnalogue?: NucleotideNaturalAnalogue;
      HELMAlias?: string;
    }) {
      await pageObject.openTab(NucleotidePresetTab.Base);
      await selectAtomAndBonds(page, {
        atomIds: options.atomIds,
        bondIds: options.bondIds,
      });
      await pageObject.markAsBase();

      if (options.code) {
        await locators.baseTab.codeEditbox.fill(options.code);
      }
      if (options.name) {
        await locators.baseTab.nameEditbox.fill(options.name);
      }
      if (options.naturalAnalogue) {
        await locators.baseTab.naturalAnalogueCombobox.click();
        await page.getByTestId(options.naturalAnalogue).click();
      }
      if (!options.HELMAlias) {
        return;
      }

      await pageObject.openAliasesSection(NucleotidePresetTab.Base);
      await locators.baseTab.aliasesSection.helmAliasEditbox.click();
      await page.keyboard.type(options.HELMAlias);
    },

    async setupSugar(options: {
      atomIds: number[];
      bondIds: number[];
      code?: string;
      name?: string;
      HELMAlias?: string;
    }) {
      await pageObject.openTab(NucleotidePresetTab.Sugar);
      await selectAtomAndBonds(page, {
        atomIds: options.atomIds,
        bondIds: options.bondIds,
      });
      await pageObject.markAsSugar();

      if (options.code) {
        await locators.sugarTab.codeEditbox.fill(options.code);
      }
      if (options.name) {
        await locators.sugarTab.nameEditbox.fill(options.name);
      }
      if (!options.HELMAlias) {
        return;
      }

      await pageObject.openAliasesSection(NucleotidePresetTab.Sugar);
      await locators.sugarTab.aliasesSection.helmAliasEditbox.click();
      await page.keyboard.type(options.HELMAlias);
    },

    async setupPhosphate(options: {
      atomIds: number[];
      bondIds: number[];
      code?: string;
      name?: string;
      HELMAlias?: string;
    }) {
      await pageObject.openTab(NucleotidePresetTab.Phosphate);
      await selectAtomAndBonds(page, {
        atomIds: options.atomIds,
        bondIds: options.bondIds,
      });
      await pageObject.markAsPhosphate();

      if (options.code) {
        await locators.phosphateTab.codeEditbox.fill(options.code);
      }
      if (options.name) {
        await locators.phosphateTab.nameEditbox.fill(options.name);
      }
      if (!options.HELMAlias) {
        return;
      }

      await pageObject.openAliasesSection(NucleotidePresetTab.Phosphate);
      await locators.phosphateTab.aliasesSection.helmAliasEditbox.click();
      await page.keyboard.type(options.HELMAlias);
    },
  };

  return pageObject;
};
