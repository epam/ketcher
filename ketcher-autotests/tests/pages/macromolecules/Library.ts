import { Page, Locator, expect } from '@playwright/test';
import { Monomer, PresetType } from '@utils/types';
import { RNABuilder, type RNABuilderLocators } from './library/RNABuilder';
import {
  FavoriteStarSymbol,
  LibraryTab,
  monomerLibraryTypeLocation,
  RNASection,
  rnaSectionArea,
  rnaTabPresetsSection,
} from '../constants/library/Constants';
import { ContextMenu } from '../common/ContextMenu';
import { LibraryPresetOption } from '../constants/contextMenu/Constants';
import { getCoordinatesOfTheMiddleOfTheCanvas } from '../../utils/clicks';
import { waitForRender } from '../../utils/common/loaders/waitForRender';
import { moveMouseAway } from '../../utils/moveMouseAway';
import { Preset } from '../constants/monomers/Presets';
import { getVisibleCanvas } from '@utils/canvas';

type PresetsSectionLocators = {
  newPresetsButton: Locator;
};

type RNATabLocators = {
  rnaAccordion: Locator;
  rnaEditor: Locator & RNABuilderLocators;
  presetsSection: Locator & PresetsSectionLocators;
  sugarsSection: Locator;
  basesSection: Locator;
  phosphatesSection: Locator;
  nucleotidesSection: Locator;
};

type LibraryLocators = {
  libraryBody: Locator;
  searchEditbox: Locator;
  hideLibraryButton: Locator;
  showLibraryButton: Locator;
  favoritesTab: Locator;
  peptidesTab: Locator;
  rnaTab: Locator & RNATabLocators;
  chemTab: Locator;
};

export const Library = (page: Page) => {
  const getElement = (dataTestId: string): Locator =>
    page.getByTestId(dataTestId);

  const presetsSection: Locator & PresetsSectionLocators = Object.assign(
    page.getByTestId(RNASection.Presets),
    {
      newPresetsButton: page.getByTestId('new-preset-button'),
    },
  );

  const rnaTab: Locator & RNATabLocators = Object.assign(
    page.getByTestId(LibraryTab.RNA),
    {
      rnaAccordion: page.getByTestId('rna-accordion'),
      rnaEditor: Object.assign(
        page.getByTestId('rna-editor'),
        RNABuilder(page),
      ),
      presetsSection,
      sugarsSection: page.getByTestId(RNASection.Sugars),
      basesSection: page.getByTestId(RNASection.Bases),
      phosphatesSection: page.getByTestId(RNASection.Phosphates),
      nucleotidesSection: page.getByTestId(RNASection.Nucleotides),
    },
  );

  const locators: LibraryLocators = {
    libraryBody: page.getByTestId('monomer-library'),
    searchEditbox: page.getByTestId('monomer-library-input'),
    hideLibraryButton: page.getByTestId('hide-monomer-library'),
    showLibraryButton: page.getByTestId('show-monomer-library'),
    favoritesTab: page.getByTestId(LibraryTab.Favorites),
    peptidesTab: page.getByTestId(LibraryTab.Peptides),
    rnaTab,
    chemTab: page.getByTestId(LibraryTab.CHEM),
  };

  const rnaBuilder = RNABuilder(page);

  const pageObject = {
    ...locators,

    rnaBuilder,

    async hideLibrary() {
      if (await locators.hideLibraryButton.isHidden()) {
        return;
      }

      await locators.hideLibraryButton.click();
      await locators.searchEditbox.waitFor({ state: 'hidden' });
    },

    async showLibrary() {
      if (await locators.showLibraryButton.isHidden()) {
        return;
      }

      await locators.showLibraryButton.click();
      await locators.searchEditbox.waitFor({ state: 'visible' });
    },

    async switchToFavoritesTab() {
      if (
        (await locators.favoritesTab.getAttribute('aria-selected')) !== 'true'
      ) {
        await pageObject.openTab(LibraryTab.Favorites);
      }
    },

    async switchToPeptidesTab() {
      if (
        (await locators.peptidesTab.getAttribute('aria-selected')) !== 'true'
      ) {
        await pageObject.openTab(LibraryTab.Peptides);
      }
    },

    async switchToRNATab() {
      if ((await locators.rnaTab.getAttribute('aria-selected')) !== 'true') {
        await pageObject.openTab(LibraryTab.RNA);
      }
    },

    async switchToCHEMTab() {
      if ((await locators.chemTab.getAttribute('aria-selected')) !== 'true') {
        await pageObject.openTab(LibraryTab.CHEM);
      }
    },

    async clickOnMonomer(monomer: Monomer | PresetType) {
      await getElement(monomer.testId).click();
    },

    async setSearchValue(value = '') {
      await locators.searchEditbox.fill(value);
    },

    async getSearchValue(): Promise<string | null> {
      return await locators.searchEditbox.inputValue();
    },

    async isTabOpened(libraryTab: LibraryTab): Promise<boolean> {
      const ariaSelected =
        await getElement(libraryTab).getAttribute('aria-selected');
      return ariaSelected === 'true';
    },

    async openTab(libraryTab: LibraryTab) {
      if (await pageObject.isTabOpened(libraryTab)) {
        return;
      }

      await expect(getElement(libraryTab)).toBeInViewport();
      await getElement(libraryTab).click();
    },

    async isRNASectionOpened(rnaSection: RNASection): Promise<boolean> {
      return await getElement(rnaSectionArea[rnaSection]).isVisible();
    },

    async openRNASection(rnaSection: RNASection) {
      await pageObject.openTab(LibraryTab.RNA);
      if (await pageObject.isRNASectionOpened(rnaSection)) {
        return;
      }

      await expect(getElement(rnaSection)).toBeInViewport();
      await getElement(rnaSection).click();
    },

    async getMonomerLibraryLocation(monomer: Monomer | PresetType) {
      return monomer.monomerType
        ? monomerLibraryTypeLocation[monomer.monomerType]
        : rnaTabPresetsSection;
    },

    /**
    Navigates to the tab and section (if applicable) where the monomer is located.
    */
    async goToMonomerLibraryLocation(monomer: Monomer | PresetType) {
      const { libraryTab, rnaSection } =
        await pageObject.getMonomerLibraryLocation(monomer);

      await pageObject.openTab(libraryTab);

      if (rnaSection) {
        await pageObject.openRNASection(rnaSection);
      }
    },

    /**
    Selects a monomer by navigating to the corresponding tab and clicking on the monomer.
    If the monomer belongs to an RNA-specific accordion group, it expands the accordion item.
    */
    async selectMonomer(
      monomer: Monomer | PresetType,
      shouldSelectOnFavoritesTab = false,
    ) {
      if (shouldSelectOnFavoritesTab) {
        await pageObject.openTab(LibraryTab.Favorites);
      } else {
        await pageObject.goToMonomerLibraryLocation(monomer);
      }

      const monomerCard = getElement(monomer.testId);
      const monomerCardBbox = await monomerCard.boundingBox();
      await monomerCard.click({
        position: {
          x: monomerCardBbox?.width ? monomerCardBbox.width / 2 : 0,
          y: monomerCardBbox?.height ? monomerCardBbox.height - 10 : 0,
        },
      });
    },

    /**
    Hovers a monomer by navigating to the corresponding tab and clicking on the monomer.
    If the monomer belongs to an RNA-specific accordion group, it expands the accordion item.
    */
    async hoverMonomer(
      monomer: Monomer | PresetType,
      shouldSelectOnFavoritesTab = false,
    ) {
      if (shouldSelectOnFavoritesTab) {
        await pageObject.openTab(LibraryTab.Favorites);
      } else {
        await pageObject.goToMonomerLibraryLocation(monomer);
      }

      await getElement(monomer.testId).hover();
    },

    getMonomerLibraryCardLocator(monomer: Monomer | PresetType) {
      return getElement(monomer.testId);
    },

    /** The three-dot ("Actions") button of a monomer card (absent for ambiguous monomers). */
    getMonomerCardDotsButton(monomer: Monomer | PresetType): Locator {
      return this.getMonomerLibraryCardLocator(monomer).locator('button.dots');
    },

    /** Locates a library card by its `${code}___${name}` testid (for cards created at runtime). */
    getMonomerCardByCodeAndNameLocator(code: string, name: string): Locator {
      return getElement(`${code}___${name}`);
    },

    /** Opens the three-dot menu of a monomer card. */
    async openMonomerCardMenu(
      monomer: Monomer | PresetType,
      shouldSelectOnFavoritesTab = false,
    ) {
      if (shouldSelectOnFavoritesTab) {
        await this.openTab(LibraryTab.Favorites);
      } else {
        await this.goToMonomerLibraryLocation(monomer);
      }

      const card = this.getMonomerLibraryCardLocator(monomer);
      await expect(card).toBeVisible();
      await this.getMonomerCardDotsButton(monomer).click();
    },

    /** An item of the open card three-dot menu. */
    getCardMenuItemLocator(option: LibraryPresetOption): Locator {
      return getElement(option).first();
    },

    /**
    Clicks an item of the open card three-dot menu. The menu eases into its
    final position after opening, so a regular click fails Playwright's
    stability check — the click event is dispatched directly instead.
    */
    async clickCardMenuItem(option: LibraryPresetOption) {
      await this.getCardMenuItemLocator(option).dispatchEvent('click');
    },

    getMonomerHELMAlias(monomer: Monomer | PresetType) {
      return getElement(monomer.testId).evaluate(
        (element) => element.dataset.helm,
      );
    },

    getMonomerAxoLabsAlias(monomer: Monomer | PresetType) {
      return getElement(monomer.testId).evaluate(
        (element) => element.dataset.axolabs,
      );
    },

    getMonomerIDTAliasBase(monomer: Monomer | PresetType) {
      return getElement(monomer.testId).evaluate(
        (element) => element.dataset.idtaliasBase,
      );
    },

    getMonomerIDTAliasEp5(monomer: Monomer | PresetType) {
      return getElement(monomer.testId).evaluate(
        (element) => element.dataset.idtaliasModificationsEndpoint5,
      );
    },
    getMonomerIDTAliasEp3(monomer: Monomer | PresetType) {
      return getElement(monomer.testId).evaluate(
        (element) => element.dataset.idtaliasModificationsEndpoint3,
      );
    },
    getMonomerIDTAliasInternal(monomer: Monomer | PresetType) {
      return getElement(monomer.testId).evaluate(
        (element) => element.dataset.idtaliasModificationsInternal,
      );
    },
    getMonomerModificationTypes(monomer: Monomer | PresetType) {
      return getElement(monomer.testId).evaluate(
        (element) => element.dataset.modificationtype,
      );
    },

    async isMonomerExist(
      monomer: Monomer | PresetType,
      shouldSelectOnFavoritesTab = false,
    ): Promise<boolean> {
      if (shouldSelectOnFavoritesTab) {
        await pageObject.openTab(LibraryTab.Favorites);
      } else {
        await pageObject.goToMonomerLibraryLocation(monomer);
      }

      return await getElement(monomer.testId).isVisible();
    },

    /**
    Locator of the arrow button (autochain) on the monomer card
    */
    getMonomerAutochainButton(monomer: Monomer): Locator {
      return page.getByTestId(monomer.testId).locator('.autochain');
    },

    /**
    Hover over the arrow button on the monomer card
    */
    async hoverMonomerAutochain(monomer: Monomer) {
      await pageObject.goToMonomerLibraryLocation(monomer);

      const card = page.getByTestId(monomer.testId);
      await card.hover();

      const btn = pageObject.getMonomerAutochainButton(monomer);
      await btn.waitFor({ state: 'visible' });
      await btn.hover();
    },

    /**
    Click on the arrow button on the monomer card
    */
    async clickMonomerAutochain(monomer: Monomer | PresetType) {
      await pageObject.goToMonomerLibraryLocation(monomer);

      const card = page.getByTestId(monomer.testId);
      await card.hover();

      const btn = pageObject.getMonomerAutochainButton(monomer);
      await btn.waitFor({ state: 'visible' });
      await btn.click();
    },

    async dragMonomerOnCanvas(
      monomer: Monomer | PresetType,
      coordinates: { x: number; y: number; fromCenter?: boolean },
      shouldSelectOnFavoritesTab = false,
      options: { timeOut?: number } = {},
    ) {
      const canvas = await getVisibleCanvas(page);
      const canvasBB = await canvas.boundingBox();

      if (!canvasBB) {
        throw new Error('Unable to get boundingBox for canvas');
      }
      let x = canvasBB.x + coordinates.x;
      let y = canvasBB.y + coordinates.y;

      if (coordinates.fromCenter) {
        const centerOfCanvas = await getCoordinatesOfTheMiddleOfTheCanvas(page);

        x = x + centerOfCanvas.x;
        y = y + centerOfCanvas.y;
      }

      await pageObject.hoverMonomer(monomer, shouldSelectOnFavoritesTab);
      await page.mouse.down();
      await page.mouse.move(x, y);
      await waitForRender(
        page,
        async () => {
          await page.mouse.up();
        },
        options.timeOut,
      );
    },

    /**
    Selects a custom preset by navigating to the Presets tab and clicking on the preset.
    */
    async selectCustomPreset(presetTestId: string) {
      await pageObject.goToMonomerLibraryLocation(Preset.A);

      const presetCard = getElement(presetTestId);
      const presetCardBbox = await presetCard.boundingBox();

      await presetCard.click({
        position: {
          x: presetCardBbox?.width ? presetCardBbox.width / 2 : 0,
          y: presetCardBbox?.height ? presetCardBbox.height - 10 : 0,
        },
      });
    },

    async rightClickOnPreset(preset: Monomer) {
      if (preset.monomerType) {
        throw new Error(
          `Given monomer with alias ${preset.alias} is not a Preset`,
        );
      } else {
        await pageObject.goToMonomerLibraryLocation(Preset.A);
        await ContextMenu(page, getElement(preset.testId)).open();
      }
    },

    /**
    Adds a monomer to favorites by navigating to the corresponding tab and clicking on the monomer's favorite icon.
    If the monomer belongs to an RNA-specific accordion group, it expands the accordion item.
    */
    async addMonomerToFavorites(monomer: Monomer | PresetType) {
      await pageObject.goToMonomerLibraryLocation(monomer);

      const favoritesStar = page
        .getByTestId(monomer.testId)
        .getByText(FavoriteStarSymbol);
      const isFavorite = (await favoritesStar.getAttribute('class'))?.includes(
        'visible',
      );

      if (!isFavorite) {
        await favoritesStar.click();
      }
    },

    /**
    Removes a monomer from favorites by navigating to the Favorites tab and clicking on the monomer's favorite icon.
    */
    async removeMonomerFromFavorites(
      monomer: Monomer | PresetType,
      shouldRemoveFromFavoritesTab = true,
    ) {
      if (shouldRemoveFromFavoritesTab) {
        await pageObject.openTab(LibraryTab.Favorites);
      } else {
        await pageObject.goToMonomerLibraryLocation(monomer);
      }

      const favoritesStar = page
        .getByTestId(monomer.testId)
        .getByText(FavoriteStarSymbol);
      const isFavorite = (await favoritesStar.getAttribute('class'))?.includes(
        'visible',
      );

      if (isFavorite) {
        await favoritesStar.click();
      }
    },

    /**
    Selects multiple monomers by iterating through the provided list of monomers.
    For each monomer, it navigates to the corresponding tab and clicks on the monomer.
    If a monomer belongs to an RNA-specific accordion group, it expands the accordion item.
    */
    async selectMonomers(monomers: Array<Monomer>) {
      for (const monomer of monomers) {
        await pageObject.selectMonomer(monomer);
      }
    },

    /**
    Adds multiple monomers to favorites by iterating through the provided list of monomers.
    For each monomer, it navigates to the corresponding tab, expands the accordion (if needed),
    and clicks on the monomer's favorite icon.
    */
    async addMonomersToFavorites(monomers: Array<Monomer>) {
      for (const monomer of monomers) {
        await moveMouseAway(page);
        await pageObject.addMonomerToFavorites(monomer);
      }
    },

    /**
    Removes multiple monomers from favorites by iterating through the provided list of monomers.
    */
    async removeMonomersFromFavorites(monomers: Array<Monomer>) {
      for (const monomer of monomers) {
        await pageObject.removeMonomerFromFavorites(monomer);
      }
    },

    async newPreset() {
      await pageObject.openRNASection(RNASection.Presets);
      await presetsSection.newPresetsButton.click();
    },
  };

  return pageObject;
};

export type LibraryLocatorsType = ReturnType<typeof Library>;
