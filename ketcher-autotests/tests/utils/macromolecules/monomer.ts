import { expect, Locator, Page } from '@playwright/test';
import { SelectionToolType } from '@tests/pages/constants/areaSelectionTool/Constants';
import { dragMouseTo } from '../clicks';
import { Monomer, MonomerType, SymbolType } from '../types';
import { waitForRender } from '../common/loaders/waitForRender';
import {
  MacroBondTool,
  MicroBondTool,
} from '@tests/pages/constants/bondSelectionTool/Constants';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { ContextMenu } from '@tests/pages/common/ContextMenu';
import {
  MonomerOption,
  SequenceSymbolOption,
} from '@tests/pages/constants/contextMenu/Constants';

export async function moveMonomer(
  page: Page,
  monomer: Locator,
  x: number,
  y: number,
) {
  await CommonLeftToolbar(page).areaSelectionTool(SelectionToolType.Rectangle);
  await monomer.click();
  await dragMouseTo(page, x, y);
}

export async function moveMonomerToPosition(
  page: Page,
  monomer: Locator,
  x: number,
  y: number,
) {
  await expect(page.getByTestId('paste-preview')).toHaveCount(0);
  await CommonLeftToolbar(page).areaSelectionTool(SelectionToolType.Rectangle);
  const shape = monomer.getByTestId('shape');
  await shape.click();
  await shape.hover({ force: true });
  const box = await shape.boundingBox();
  if (!box) {
    throw new Error('Unable to get boundingBox for monomer shape');
  }
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // Mouse events use integer page coordinates; retain the fractional grip offset.
  const grip = { x: Math.round(center.x), y: Math.round(center.y) };
  await page.mouse.move(grip.x, grip.y);
  await dragMouseTo(
    page,
    Math.round(x + grip.x - center.x),
    Math.round(y + grip.y - center.y),
  );
  await expect
    .poll(async () => {
      const box = await shape.boundingBox();
      return box
        ? { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        : null;
    })
    .toEqual({
      x: expect.closeTo(x, 0),
      y: expect.closeTo(y, 0),
    });
}

export async function moveMonomerOnMicro(
  page: Page,
  monomer: Locator,
  x: number,
  y: number,
) {
  await CommonLeftToolbar(page).handTool();
  await CommonLeftToolbar(page).areaSelectionTool(SelectionToolType.Rectangle);
  await waitForRender(page, async () => {
    await monomer.click();
  });
  await dragMouseTo(page, x, y);
}

export async function connectMonomersWithBonds(
  page: Page,
  monomerNames: string[],
  bondType: MacroBondTool | MicroBondTool = MacroBondTool.Single,
) {
  await CommonLeftToolbar(page).bondTool(bondType);

  for (let i = 0; i < monomerNames.length - 1; i++) {
    const currentMonomer = monomerNames[i];
    const nextMonomer = monomerNames[i + 1];

    await getMonomerLocator(page, { monomerAlias: currentMonomer })
      .first()
      .hover();
    await page.mouse.down();
    await getMonomerLocator(page, { monomerAlias: nextMonomer })
      .first()
      .hover();
    await page.mouse.up();
  }
}

export type MonomerLocatorOptions = {
  numberOfAttachmentPoints?: string;
  rValues?: boolean[];
  hydrogenConnectionNumber?: string | number;
  naturalAnalogue?: string;
} & (
  | {
      monomerAlias?: string;
      monomerType?: MonomerType;
      monomerId?: string | number;
    }
  | Monomer
);

export enum AttachmentPoint {
  R1 = 'R1',
  R2 = 'R2',
  R3 = 'R3',
  R4 = 'R4',
  R5 = 'R5',
  R6 = 'R6',
  R7 = 'R7',
  R8 = 'R8',
}

type AttachmentPointLocatorOptions = {
  attachmentPointAlias?: AttachmentPoint;
  parentMonomerId?: string | number;
};

/**
 * This function returns locator for monomer in the macromolecule editor.
 * It can be used to find monomers by their alias, type, or ID. It also allows for additional options such as number of attachment points, R values, and hydrogen connection number.
 * It can be used to find monomers by specisic monomer enums, such as Bases, Sugars, and Peptides.
 * It is useful for automating tests and interactions with the macromolecule editor in Ketcher.
 * @param {Page} page - The Playwright page instance where the monomer is located.
 * @param {MonomerLocatorOptions} options - Options for locating the monomer.
 * @returns {Locator} - The locator for the specified monomer.
 * @example
 * const { test, expect } = require('@playwright/test');
 * const { getMonomerLocator } = require('./path/to/your/module');
 * const { Page } = require('playwright');
 *
 * test('should locate a monomer by alias', async ({ page }) => {
 *   const locator = getMonomerLocator(page, { monomerAlias: 'A' });
 *   await expect(locator).toBeVisible();
 * });
 *
 * test('should locate a monomer by type', async ({ page }) => {
 *   const locator = getMonomerLocator(page, { monomerType: MonomerType.AminoAcid });
 *   await expect(locator).toBeVisible();
 * });
 *
 * test('should locate a monomer by ID', async ({ page }) => {
 *   const locator = getMonomerLocator(page, { monomerId: 123 });
 *   await expect(locator).toBeVisible();
 * });
 *
 * test('should locate a monomer with specific options', async ({ page }) => {
 *   const locator = getMonomerLocator(page, {
 *     monomerAlias: 'A',
 *     numberOfAttachmentPoints: '2',
 *     rValues: [true, false],
 *     hydrogenConnectionNumber: '1',
 *   });
 *   await expect(locator).toBeVisible();
 * });
 *
 * test('should take a screenshot of the monomer', async ({ page }) => {
 *   const locator = getMonomerLocator(page, { monomerAlias: 'A' });
 *   await expect(locator).toHaveScreenshot();
 * });
 *
 * test('should take a screenshot of the monomer with specific options', async ({ page }) => {
 *   const locator = getMonomerLocator(page, {
 *     monomerAlias: 'A',
 *     numberOfAttachmentPoints: '2',
 *     rValues: [true, false],
 *     hydrogenConnectionNumber: '1',
 *   });
 *   await expect(locator).toHaveScreenshot();
 *
 * test('should take a screenshot of the monomer from Bases', async ({ page }) => {
 *  const locator = getMonomerLocator(page, Base.A);
 *  await expect(locator).toHaveScreenshot();
 * });
 *
 * test('should take a screenshot of the monomer from Sugars and with specific options', async ({ page }) => {
 *   const locator = getMonomerLocator(page, {
 *     ...Sugar.fR,
 *     rValues: [true, true, true],
 *   });
 *   await expect(locator).toHaveScreenshot();
 **/

export function getMonomerLocator(page: Page, options: MonomerLocatorOptions) {
  const attributes: { [key: string]: string } = {};

  attributes['data-testid'] = 'monomer';

  if ('testId' in options) {
    attributes['data-monomeralias'] = options.alias;
    attributes['data-monomertype'] = options.monomerType;
  } else {
    const { monomerAlias, monomerType, monomerId } = options;
    if (monomerAlias) attributes['data-monomeralias'] = monomerAlias;
    if (monomerType) attributes['data-monomertype'] = monomerType;
    if (monomerId) attributes['data-monomerid'] = String(monomerId);
  }

  const {
    numberOfAttachmentPoints,
    rValues,
    hydrogenConnectionNumber,
    naturalAnalogue,
  } = options;

  if (numberOfAttachmentPoints) {
    attributes['data-number-of-attachment-points'] = numberOfAttachmentPoints;
  }

  if (Object.hasOwn(options, 'hydrogenConnectionNumber')) {
    attributes['data-hydrogen-connection-number'] = String(
      hydrogenConnectionNumber,
    );
  }

  if (rValues) {
    rValues.forEach((value, index) => {
      attributes[`data-R${index + 1}`] = `${value}`;
    });
  }

  if (naturalAnalogue) {
    attributes['data-naturalAnalogue'] = naturalAnalogue;
  }

  const attributeSelectors = Object.entries(attributes)
    .map(([key, value]) => `[${key}="${value}"]`)
    .join('');

  return page.locator(attributeSelectors).filter({ visible: true });
}

export function getAttachmentPointLocator(
  root: Page | Locator,
  options: AttachmentPoint | AttachmentPointLocatorOptions = {},
) {
  const normalizedOptions =
    typeof options === 'string' ? { attachmentPointAlias: options } : options;

  const attributes: { [key: string]: string } = {
    'data-testid': 'monomer-attachment-point',
  };

  if (normalizedOptions.attachmentPointAlias) {
    attributes['data-attachment-point-alias'] =
      normalizedOptions.attachmentPointAlias;
  }

  if (Object.hasOwn(normalizedOptions, 'parentMonomerId')) {
    attributes['data-parent-monomer-id'] = String(
      normalizedOptions.parentMonomerId,
    );
  }

  return root
    .locator(
      Object.entries(attributes)
        .map(([key, value]) => `[${key}="${value}"]`)
        .join(''),
    )
    .filter({ visible: true });
}

export async function createRNAAntisenseChain(page: Page, monomer: Locator) {
  await waitForRender(page, async () => {
    await ContextMenu(page, monomer).click(
      MonomerOption.CreateAntisenseRNAStrand,
    );
  });
}

export async function modifyInRnaBuilder(page: Page, symbolLocator: Locator) {
  await waitForRender(page, async () => {
    await ContextMenu(page, symbolLocator).click(
      SequenceSymbolOption.ModifyInRNABuilder,
    );
  });
}

export async function createDNAAntisenseChain(page: Page, monomer: Locator) {
  await waitForRender(page, async () => {
    await ContextMenu(page, monomer).click(
      MonomerOption.CreateAntisenseDNAStrand,
    );
  });
}

export async function deleteHydrogenBond(page: Page, symbol: Locator) {
  await waitForRender(page, async () => {
    await ContextMenu(page, symbol).click(
      SequenceSymbolOption.DeleteHydrogenBonds,
    );
  });
}

type SymbolLocatorOptions = {
  symbolAlias?: string;
  symbolId?: string | number;
  chainId?: string | number;
  sideConnectionNumber?: string | number;
  hasLeftConnection?: boolean;
  hasRightConnection?: boolean;
  hydrogenConnectionNumber?: string | number;
  dataSymbolType?: SymbolType;
  nodeIndexOverall?: string | number;
  isAntisense?: string | boolean;
};

export function getSymbolLocator(
  page: Page,
  options: SymbolLocatorOptions,
): Locator {
  const attributes: { [key: string]: string } = {};

  attributes['data-testid'] = 'sequence-item';

  const {
    symbolAlias,
    symbolId,
    chainId,
    sideConnectionNumber,
    hasLeftConnection,
    hasRightConnection,
    hydrogenConnectionNumber,
    dataSymbolType,
    nodeIndexOverall,
    isAntisense,
  } = options;
  if (Object.hasOwn(options, 'symbolId')) {
    attributes['data-symbol-id'] = String(symbolId);
  }
  if (Object.hasOwn(options, 'symbolAlias')) {
    attributes['data-symbol-alias'] = String(symbolAlias);
  }
  if (Object.hasOwn(options, 'chainId')) {
    attributes['data-chain-id'] = String(chainId);
  }
  if (Object.hasOwn(options, 'sideConnectionNumber')) {
    attributes['data-side-connection-number'] = String(sideConnectionNumber);
  }
  if (Object.hasOwn(options, 'hasLeftConnection')) {
    attributes['data-has-left-connection'] = String(hasLeftConnection);
  }
  if (Object.hasOwn(options, 'hasRightConnection')) {
    attributes['data-has-right-connection'] = String(hasRightConnection);
  }
  if (Object.hasOwn(options, 'hydrogenConnectionNumber')) {
    attributes['data-hydrogen-connection-number'] = String(
      hydrogenConnectionNumber,
    );
  }
  if (dataSymbolType) attributes['data-symbol-type'] = dataSymbolType;
  if (Object.hasOwn(options, 'nodeIndexOverall')) {
    attributes['data-nodeIndexOverall'] = String(nodeIndexOverall);
  }
  if (Object.hasOwn(options, 'isAntisense')) {
    attributes['data-isAntisense'] = String(isAntisense);
  }

  const attributeSelectors = Object.entries(attributes)
    .map(([key, value]) => `[${key}="${value}"]`)
    .join('');

  const locator = symbolAlias
    ? page.locator(attributeSelectors).getByText(symbolAlias)
    : page.locator(attributeSelectors);

  return locator.filter({ visible: true });
}
