import { getExpandedToolbarWidth } from './getExpandedToolbarWidth';

// Expected values are the widths measured in the browser on the default
// toolbar: 21 icon buttons, four dividers, the mode switcher and the zoom.
const defaultParams = {
  hiddenButtons: [],
  customButtonsCount: 0,
  hasModeSwitcher: true,
};

describe('getExpandedToolbarWidth', () => {
  it('matches the narrow layout with an icon-only mode switcher', () => {
    expect(
      getExpandedToolbarWidth({ ...defaultParams, containerWidth: 880 }),
    ).toBe(829);
  });

  it('adds the mode switcher label from a 900px wide container', () => {
    expect(
      getExpandedToolbarWidth({ ...defaultParams, containerWidth: 1600 }),
    ).toBe(963);
  });

  it('subtracts hidden top toolbar buttons and ignores other toolbars', () => {
    const hiddenButtons = [
      'text',
      'layout',
      'arom',
      'dearom',
      'check',
      'analyse',
      'recognize',
      'miew',
      'enhanced-stereo',
      'settings',
      'help',
      'about',
    ];

    expect(
      getExpandedToolbarWidth({
        ...defaultParams,
        containerWidth: 690,
        hiddenButtons,
      }),
    ).toBe(829 - 9 * 32);
  });

  it('drops the mode switcher and its divider when there is none', () => {
    expect(
      getExpandedToolbarWidth({
        ...defaultParams,
        containerWidth: 800,
        hasModeSwitcher: false,
      }),
    ).toBe(829 - 28 - 13);
  });

  it('drops the zoom controls but keeps their divider when zoom-list is hidden', () => {
    expect(
      getExpandedToolbarWidth({
        ...defaultParams,
        containerWidth: 800,
        hiddenButtons: ['zoom-list'],
      }),
    ).toBe(829 - 64);
  });

  it('counts custom buttons as icon buttons behind one divider', () => {
    expect(
      getExpandedToolbarWidth({
        ...defaultParams,
        containerWidth: 800,
        customButtonsCount: 2,
      }),
    ).toBe(829 + 2 * 32 + 13);
    expect(
      getExpandedToolbarWidth({
        ...defaultParams,
        containerWidth: 1100,
        customButtonsCount: 2,
      }),
    ).toBe(963 + 2 * 32 + 13);
  });
});
