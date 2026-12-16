// macOS reserves Cmd+Option+D (show/hide the Dock), so the page never receives
// it. The sequence-type hotkeys must have a primary shortcut that macOS lets
// through, and the tooltip must show that one.

type HotkeyModules = {
  hotkeysConfiguration: typeof import('../editorEvents').hotkeysConfig;
  keyNorm: typeof import('../../../utilities/keynorm').keyNorm;
  initHotKeys: typeof import('../../../utilities/keynorm').initHotKeys;
  generateMenuShortcuts: typeof import('../../../utilities/shortcutsUtil').generateMenuShortcuts;
};

const loadOnPlatform = async (
  platform: string,
  isMacOs: boolean,
): Promise<HotkeyModules> => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);

  vi.resetModules();
  vi.doMock('react-device-detect', () => ({ isMacOs }));
  const { hotkeysConfig: hotkeysConfiguration } =
    await import('../editorEvents');
  const { keyNorm, initHotKeys } = await import('../../../utilities/keynorm');
  const { generateMenuShortcuts } =
    await import('../../../utilities/shortcutsUtil');

  return {
    hotkeysConfiguration,
    keyNorm,
    initHotKeys,
    generateMenuShortcuts,
  };
};

const keydown = (code: string, init: KeyboardEventInit) =>
  new KeyboardEvent('keydown', { code, ...init });

const cases = [
  { action: 'RNASequenceType', code: 'KeyR', letter: 'R' },
  { action: 'DNASequenceType', code: 'KeyD', letter: 'D' },
  { action: 'PEPTIDESequenceTYpe', code: 'KeyP', letter: 'P' },
] as const;

describe('sequence-type hotkeys', () => {
  afterAll(() => {
    vi.restoreAllMocks();
    vi.doUnmock('react-device-detect');
    vi.resetModules();
  });

  describe('on macOS', () => {
    let modules: HotkeyModules;
    beforeAll(async () => {
      modules = await loadOnPlatform('MacIntel', true);
    });

    it.each(cases)(
      '$action is triggered by Ctrl+Option+$letter',
      ({ action, code }) => {
        const { hotkeysConfiguration, keyNorm, initHotKeys } = modules;
        const hotKeys = initHotKeys(hotkeysConfiguration);

        expect(
          keyNorm.lookup(
            hotKeys,
            keydown(code, { ctrlKey: true, altKey: true }),
          ),
        ).toEqual([action]);
      },
    );

    it.each(cases)(
      '$action still accepts Cmd+Option+$letter',
      ({ action, code }) => {
        const { hotkeysConfiguration, keyNorm, initHotKeys } = modules;
        const hotKeys = initHotKeys(hotkeysConfiguration);

        expect(
          keyNorm.lookup(
            hotKeys,
            keydown(code, { metaKey: true, altKey: true }),
          ),
        ).toEqual([action]);
      },
    );

    it.each(cases)(
      '$action tooltip shows Ctrl+Option+$letter',
      ({ action, letter }) => {
        const { hotkeysConfiguration, generateMenuShortcuts } = modules;

        expect(generateMenuShortcuts(hotkeysConfiguration)[action]).toBe(
          `Ctrl+Option+${letter}`,
        );
      },
    );
  });

  describe('on Windows and Linux', () => {
    let modules: HotkeyModules;
    beforeAll(async () => {
      modules = await loadOnPlatform('Win32', false);
    });

    it.each(cases)(
      '$action is triggered by Ctrl+Alt+$letter, as before',
      ({ action, code, letter }) => {
        const {
          hotkeysConfiguration,
          keyNorm,
          initHotKeys,
          generateMenuShortcuts,
        } = modules;
        const hotKeys = initHotKeys(hotkeysConfiguration);

        expect(
          keyNorm.lookup(
            hotKeys,
            keydown(code, { ctrlKey: true, altKey: true }),
          ),
        ).toEqual([action]);
        expect(generateMenuShortcuts(hotkeysConfiguration)[action]).toBe(
          `Ctrl+Alt+${letter}`,
        );
      },
    );
  });
});
