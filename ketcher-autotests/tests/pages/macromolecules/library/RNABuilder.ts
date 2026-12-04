import { Page, Locator, expect } from '@playwright/test';
import { moveMouseAway } from '@utils/moveMouseAway';

export type RNABuilderLocators = {
  rnaBuilderSection: Locator;
  rnaEditorBody: Locator;
  nameYourStructureEditbox: Locator;
  sugarSlot: Locator;
  baseSlot: Locator;
  phosphateSlot: Locator;
  cancelButton: Locator;
  saveButton: Locator;
  addToPresetsButton: Locator;
  duplicateAndEditButton: Locator;
  editButton: Locator;
};

export const RNABuilder = (page: Page) => {
  const locators: RNABuilderLocators = {
    rnaBuilderSection: page.getByTestId('rna-builder-expand-button'),
    rnaEditorBody: page.getByTestId('rna-editor-expanded'),
    nameYourStructureEditbox: page.getByTestId('name-your-structure-editbox'),
    sugarSlot: page.getByTestId('rna-builder-slot--sugar'),
    baseSlot: page.getByTestId('rna-builder-slot--base'),
    phosphateSlot: page.getByTestId('rna-builder-slot--phosphate'),
    cancelButton: page.getByTestId('cancel-btn'),
    saveButton: page.getByTestId('save-btn'),
    addToPresetsButton: page.getByTestId('add-to-presets-btn'),
    duplicateAndEditButton: page.getByTestId('duplicate-btn'),
    editButton: page.getByTestId('edit-btn'),
  };

  const pageObject = {
    ...locators,

    async expand() {
      const isExpanded = await page
        .getByTestId('rna-editor-expanded')
        .isVisible();
      if (!isExpanded) {
        await locators.rnaBuilderSection.click();
      }
    },

    async collapse() {
      const isExpanded = await page
        .getByTestId('rna-editor-expanded')
        .isVisible();
      if (isExpanded) {
        await locators.rnaBuilderSection.click();
      }
    },

    async setCustomPresetName(name: string) {
      await moveMouseAway(page);
      await pageObject.expand();
      await expect(locators.nameYourStructureEditbox).toBeInViewport();
      await locators.nameYourStructureEditbox.fill(name);
    },

    async selectSugarSlot() {
      await moveMouseAway(page);
      await pageObject.expand();
      await expect(locators.sugarSlot).toBeInViewport();
      await locators.sugarSlot.click();
    },

    async selectBaseSlot() {
      await moveMouseAway(page);
      await pageObject.expand();
      await expect(locators.baseSlot).toBeInViewport();
      await locators.baseSlot.click();
    },

    async selectPhosphateSlot() {
      await moveMouseAway(page);
      await pageObject.expand();
      await expect(locators.phosphateSlot).toBeInViewport();
      await locators.phosphateSlot.click();
    },

    async selectPhosphatePosition(position: 'left' | 'right') {
      await this.selectPhosphateSlot();
      const bounds = await locators.phosphateSlot.boundingBox();
      if (!bounds) {
        throw new Error('Phosphate slot is not visible');
      }
      await locators.phosphateSlot.hover({
        position: { x: bounds.width - 8, y: 8 },
      });
      await locators.phosphateSlot
        .getByLabel(
          new RegExp(`^(Switch to ${position}|Phosphate on the ${position})$`),
        )
        .getByRole('button')
        .click();
    },

    async addToPresets() {
      await moveMouseAway(page);
      await pageObject.expand();
      await expect(locators.addToPresetsButton).toBeInViewport();
      await locators.addToPresetsButton.click();
    },

    async save() {
      await moveMouseAway(page);
      await pageObject.expand();
      await expect(locators.saveButton).toBeInViewport();
      await locators.saveButton.click();
    },

    async cancel() {
      await moveMouseAway(page);
      await pageObject.expand();
      await locators.cancelButton.click();
    },

    async duplicateAndEdit() {
      await moveMouseAway(page);
      await pageObject.expand();
      await locators.duplicateAndEditButton.click();
    },

    async edit() {
      await moveMouseAway(page);
      await pageObject.expand();
      await locators.editButton.click();
    },
  };

  return pageObject;
};

export type RNABuilderType = ReturnType<typeof RNABuilder>;
