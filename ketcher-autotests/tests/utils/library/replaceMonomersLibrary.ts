import { Page } from 'playwright/test';

export async function replaceMonomersLibrary(
  page: Page,
  sdfString: string,
): Promise<string | null> {
  return await page.evaluate(async (cmd) => {
    try {
      await globalThis.window.ketcher.replaceMonomersLibrary(cmd);
      return null;
    } catch (error) {
      if (error instanceof Error) {
        return error.message;
      }

      return String(error);
    }
  }, sdfString);
}
