import { shouldCollapseToolbar } from './useToolbarCollapse';

// The expanded left group is 600 px and collapses to 400 px; the right group
// is 300 px. The toolbar therefore fits expanded from a 900 px panel on.
const widths = { rightWidth: 300, expandedLeftWidth: 600 };

describe('shouldCollapseToolbar', () => {
  it('keeps the toolbar expanded while its buttons fit', () => {
    expect(
      shouldCollapseToolbar({
        ...widths,
        isCollapsed: false,
        panelWidth: 900,
        leftWidth: 600,
      }),
    ).toBe(false);
  });

  it('collapses the toolbar when its buttons do not fit', () => {
    expect(
      shouldCollapseToolbar({
        ...widths,
        isCollapsed: false,
        panelWidth: 899,
        leftWidth: 600,
      }),
    ).toBe(true);
  });

  it('keeps the toolbar collapsed until the expanded buttons fit', () => {
    expect(
      shouldCollapseToolbar({
        ...widths,
        isCollapsed: true,
        panelWidth: 899,
        leftWidth: 400,
      }),
    ).toBe(true);
  });

  it('expands the toolbar at the same width it collapses at', () => {
    expect(
      shouldCollapseToolbar({
        ...widths,
        isCollapsed: true,
        panelWidth: 900,
        leftWidth: 400,
      }),
    ).toBe(false);
  });
});
