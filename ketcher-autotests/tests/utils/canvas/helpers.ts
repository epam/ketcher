import {
  LocatorScreenshotOptions,
  Page,
  expect,
  Locator,
} from '@playwright/test';
import { dragMouseTo } from '@utils/clicks';
import {
  waitForCustomEvent,
  waitForRender,
} from '../common/loaders/waitForRender';
import { waitForSpinnerFinishedWork } from '../common/loaders/waitForSpinnerFinishedWork/waitForSpinnerFinishedWork';
import { bondTwoMonomers } from '@utils/macromolecules/polymerBond';
import { Monomer } from '@utils/types';
import {
  getMonomerLocator,
  AttachmentPoint,
} from '@utils/macromolecules/monomer';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { SelectionToolType } from '@tests/pages/constants/areaSelectionTool/Constants';
import { Library } from '@tests/pages/macromolecules/Library';
import { MonomerPreviewTooltip } from '@tests/pages/macromolecules/canvas/MonomerPreviewTooltip';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { ContextMenu } from '@tests/pages/common/ContextMenu';
import {
  ClickTarget,
  ContextMenuOption,
} from '@tests/pages/constants/contextMenu/Constants';

const scrollBarHideCssPath = './tests/utils/hideScroll.css';

export async function takeElementScreenshot(
  page: Page,
  elementLocator: Locator,
  options?: {
    stylePath?: string | string[];
    maxDiffPixelRatio?: number;
    maxDiffPixels?: number;
    hideMonomerPreview?: boolean;
    delay?: number;
    padding?: number;
    paddingWidth?: number;
    paddingHeight?: number;
  },
) {
  if (options?.hideMonomerPreview) {
    await page.evaluate(() => {
      globalThis.dispatchEvent(new Event('hidePreview'));
    });
    await MonomerPreviewTooltip(page).waitForBecomeHidden();
  }

  let element = elementLocator;

  if ((await elementLocator.count()) > 1) {
    element = element.filter({ has: page.locator(':visible') }).first();
  }

  await element.waitFor({ state: 'visible' });

  if (!options?.padding && !options?.paddingWidth && !options?.paddingHeight) {
    await expect(element).toHaveScreenshot(options);
    return;
  }

  const box = await element.boundingBox();
  if (!box) throw new Error('Cannot get bounding box of element');

  const px = options.paddingWidth ?? options.padding ?? 0;
  const py = options.paddingHeight ?? options.padding ?? 0;

  const clip = {
    x: Math.max(box.x - px, 0),
    y: Math.max(box.y - py, 0),
    width: box.width + px * 2,
    height: box.height + py * 2,
  };

  if (options?.delay) {
    await page.waitForTimeout(options.delay);
  }

  const screenshot = await page.screenshot({ clip });

  expect(screenshot).toMatchSnapshot({
    ...options,
  });
}

export async function takePageScreenshot(
  page: Page,
  options?: {
    mask?: Locator[];
    maxDiffPixelRatio?: number;
    timeout?: number;
    hideMonomerPreview?: boolean;
    hideMacromoleculeEditorScrollBars?: boolean;
  },
) {
  await expect(page).toHaveScreenshot({
    ...options,
    stylePath: options?.hideMacromoleculeEditorScrollBars
      ? scrollBarHideCssPath
      : undefined,
  });
}

export async function takePresetsScreenshot(
  page: Page,
  options?: { mask?: Locator[]; maxDiffPixelRatio?: number },
) {
  await takeElementScreenshot(page, Library(page).rnaTab.rnaAccordion, options);
}

export async function takeRNABuilderScreenshot(
  page: Page,
  options?: {
    mask?: Locator[];
    maxDiffPixelRatio?: number;
    hideMonomerPreview?: boolean;
    timeout?: number;
  },
) {
  await takeElementScreenshot(
    page,
    Library(page).rnaTab.rnaEditor.rnaEditorBody,
    options,
  );
}

export async function takeMonomerLibraryScreenshot(
  page: Page,
  options?: {
    mask?: Locator[];
    maxDiffPixelRatio?: number;
    maxDiffPixels?: number;
    hideMonomerPreview?: boolean;
    hideMacromoleculeEditorScrollBars?: boolean;
  },
) {
  await takeElementScreenshot(page, Library(page).libraryBody, {
    ...options,
    stylePath: options?.hideMacromoleculeEditorScrollBars
      ? scrollBarHideCssPath
      : undefined,
  });
}

export async function takeEditorScreenshot(
  page: Page,
  options?: {
    mask?: Locator[];
    maxDiffPixelRatio?: number;
    maxDiffPixels?: number;
    hideMonomerPreview?: boolean;
    hideMacromoleculeEditorScrollBars?: boolean;
    stylePath?: string | string[];
  },
) {
  const stylePath = options?.stylePath;
  await takeElementScreenshot(page, await getVisibleCanvas(page), {
    ...options,
    stylePath: options?.hideMacromoleculeEditorScrollBars
      ? [
          ...(typeof stylePath === 'string' ? [stylePath] : stylePath || []),
          scrollBarHideCssPath,
        ]
      : stylePath,
  });
}

export async function takeLeftToolbarScreenshot(page: Page) {
  await takeElementScreenshot(page, page.getByTestId('left-toolbar-buttons'));
}

export async function takeLeftToolbarMacromoleculeScreenshot(page: Page) {
  await takeElementScreenshot(page, page.getByTestId('left-toolbar'));
}

export async function takeRightToolbarScreenshot(page: Page) {
  await takeElementScreenshot(page, page.getByTestId('right-toolbar'));
}

export async function takeTopToolbarScreenshot(page: Page) {
  await takeElementScreenshot(page, page.getByTestId('top-toolbar'));
}

export async function takeMultitoolDropdownScreenshot(page: Page) {
  const dropdown = page.locator('.default-multitool-dropdown');
  await expect(dropdown).toHaveScreenshot();
}

/**
 * Returns an editor screenshot
 * Usage: convenient for temporary comparison of different states
 *
 * const beforeImage = await getEditorScreenshot(page); // first snapshoot
 *
 * // some state changes implemented here
 *
 * const afterImage = await getEditorScreenshot(page); // second snashoot
 *
 * expect(beforeImage.compare(afterImage)).not.toBe(0); // comparison
 **/
export async function getEditorScreenshot(
  page: Page,
  options?: LocatorScreenshotOptions,
) {
  return await page.locator('[class*="App-module_canvas"]').screenshot(options);
}

export async function addBondedMonomersToCanvas(
  page: Page,
  monomerType: Monomer,
  initialPositionX: number,
  initialPositionY: number,
  deltaX: number,
  deltaY: number,
  amount: number,
  connectTitle1?: AttachmentPoint,
  connectTitle2?: AttachmentPoint,
) {
  const monomers = [];
  for (let index = 0; index < amount; index++) {
    await Library(page).dragMonomerOnCanvas(monomerType, {
      x: initialPositionX + deltaX * index,
      y: initialPositionY + deltaY * index,
    });
    const monomer = getMonomerLocator(page, monomerType).nth(index);
    monomers.push(monomer);
    if (index > 0) {
      await bondTwoMonomers(
        page,
        monomers[index - 1],
        monomer,
        connectTitle1,
        connectTitle2,
      );
    }
  }
  return monomers;
}

export async function copyFromCanvasToClipboardByKeyboard(
  page: Page,
  options?:
    | {
        delay?: number;
      }
    | undefined,
) {
  await pressClipboardShortcut(page, 'KeyC', 'copyOrCutComplete', options);
}

export async function copyFromCanvasToClipboardByContextMenu(
  page: Page,
  element: ClickTarget,
  option: ContextMenuOption,
) {
  const copied = await waitForCustomEvent(
    page,
    'copyOrCutComplete',
    5000,
    async () => {
      await ContextMenu(page, element).click(option);
    },
  );
  expect(copied).toBe(true);
}

export async function cutFromCanvasToClipboardByKeyboard(
  page: Page,
  options?:
    | {
        delay?: number;
      }
    | undefined,
) {
  await pressClipboardShortcut(page, 'KeyX', 'copyOrCutComplete', options);
}

export async function pasteFromClipboardToCanvasByKeyboard(
  page: Page,
  options?:
    | {
        delay?: number;
      }
    | undefined,
) {
  await pressClipboardShortcut(page, 'KeyV', 'pasteComplete', options);
}

async function pressClipboardShortcut(
  page: Page,
  key: 'KeyC' | 'KeyX' | 'KeyV',
  eventName: 'copyOrCutComplete' | 'pasteComplete',
  options?: { delay?: number },
) {
  const isEditingText = await page.evaluate(() => {
    const element = document.activeElement;
    return (
      element instanceof HTMLElement &&
      element.dataset.cliparea === undefined &&
      (element instanceof HTMLTextAreaElement ||
        (element instanceof HTMLInputElement &&
          !['button', 'submit', 'reset'].includes(element.type)) ||
        element.isContentEditable)
    );
  });
  const press = async () =>
    await waitForSpinnerFinishedWork(
      page,
      async () => await page.keyboard.press(`ControlOrMeta+${key}`, options),
    );

  if (isEditingText) {
    await press();
    return;
  }

  const eventReceived = await waitForCustomEvent(page, eventName, 5000, press);
  expect(eventReceived, `${eventName} was not received`).toBe(true);
}

export async function undoByKeyboard(
  page: Page,
  options?:
    | {
        delay?: number;
      }
    | undefined,
) {
  await expect(CommonTopLeftToolbar(page).undoButton).toBeEnabled();
  await waitForRender(page, async () => {
    await page.keyboard.press(`ControlOrMeta+KeyZ`, options);
  });
}

export async function redoByKeyboard(
  page: Page,
  options?:
    | {
        delay?: number;
      }
    | undefined,
) {
  await expect(CommonTopLeftToolbar(page).redoButton).toBeEnabled();
  await waitForRender(page, async () => {
    await page.keyboard.press(`ControlOrMeta+Shift+KeyZ`, options);
  });
}

export async function selectCanvasArea(
  page: Page,
  firstCorner: { x: number; y: number },
  secondCorner: { x: number; y: number },
) {
  await CommonLeftToolbar(page).areaSelectionTool(SelectionToolType.Rectangle);
  await page.mouse.move(firstCorner.x, firstCorner.y);
  await dragMouseTo(page, secondCorner.x, secondCorner.y);
}

/**
 * Rubber-band selection around the union of the given locators' bounding boxes.
 * Selects the rectangle area-selection tool, then drags from the top-left to
 * the bottom-right of the combined box (with a small padding).
 */
export async function rubberBandSelect(
  page: Page,
  locators: Locator[],
  padding = 10,
): Promise<void> {
  const boxes: NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>[] = [];
  for (const locator of locators) {
    boxes.push((await locator.boundingBox())!);
  }
  const minX = Math.min(...boxes.map((box) => box.x)) - padding;
  const minY = Math.min(...boxes.map((box) => box.y)) - padding;
  const maxX = Math.max(...boxes.map((box) => box.x + box.width)) + padding;
  const maxY = Math.max(...boxes.map((box) => box.y + box.height)) + padding;
  await selectCanvasArea(page, { x: minX, y: minY }, { x: maxX, y: maxY });
}

export async function getVisibleCanvas(page: Page): Promise<Locator> {
  const canvas = page.locator(`[data-testid="ketcher-canvas"]:visible`).first();
  await canvas.waitFor({
    state: 'visible',
    timeout: 10000,
  });

  return canvas;
}
