import { vi } from 'vitest';

import { renderHook } from '@testing-library/react';
import useFunctionalGroupEoc from './useFunctionalGroupEoc';
import { Action, SGroup, type FunctionalGroup } from 'ketcher-core';
import type {
  ItemEventParams,
  FunctionalGroupsContextMenuProps,
} from '../contextMenu.types';

vi.mock('react-redux', () => ({
  useDispatch: () => vi.fn(),
}));

vi.mock('src/hooks', () => ({
  useAppContext: () => ({ ketcherId: 'test-ketcher-id' }),
}));

const editor = {
  render: { ctab: {} },
  update: vi.fn(),
  rotateController: { rerender: vi.fn() },
  focusCliparea: vi.fn(),
};

vi.mock('ketcher-core', async () => ({
  ...(await vi.importActual('ketcher-core')),
  ketcherProvider: { getKetcher: () => ({ editor }) },
  setExpandMonomerSGroup: vi.fn(() => new Action()),
}));

describe('useFunctionalGroupEoc', () => {
  describe('hidden function', () => {
    it('should hide Contract Abbreviation when functional group has empty name', () => {
      const { result } = renderHook(() => useFunctionalGroupEoc());
      const [, hidden] = result.current;

      const mockFunctionalGroup = {
        name: '',
        isExpanded: true,
        relatedSGroupId: 1,
      } as FunctionalGroup;

      const params: ItemEventParams<FunctionalGroupsContextMenuProps> = {
        props: {
          id: 'test',
          functionalGroups: [mockFunctionalGroup],
        },
      } as ItemEventParams<FunctionalGroupsContextMenuProps>;

      // toExpand = false means "Contract Abbreviation"
      const shouldHide = hidden(params, false);
      expect(shouldHide).toBe(true);
    });

    it('should hide Contract Abbreviation when functional group name is only whitespace', () => {
      const { result } = renderHook(() => useFunctionalGroupEoc());
      const [, hidden] = result.current;

      const mockFunctionalGroup = {
        name: '   ',
        isExpanded: true,
        relatedSGroupId: 1,
      } as FunctionalGroup;

      const params: ItemEventParams<FunctionalGroupsContextMenuProps> = {
        props: {
          id: 'test',
          functionalGroups: [mockFunctionalGroup],
        },
      } as ItemEventParams<FunctionalGroupsContextMenuProps>;

      // toExpand = false means "Contract Abbreviation"
      const shouldHide = hidden(params, false);
      expect(shouldHide).toBe(true);
    });

    it('should not hide Contract Abbreviation when functional group has valid name', () => {
      const { result } = renderHook(() => useFunctionalGroupEoc());
      const [, hidden] = result.current;

      const mockFunctionalGroup = {
        name: 'ABS',
        isExpanded: true,
        relatedSGroupId: 1,
      } as FunctionalGroup;

      const params: ItemEventParams<FunctionalGroupsContextMenuProps> = {
        props: {
          id: 'test',
          functionalGroups: [mockFunctionalGroup],
        },
      } as ItemEventParams<FunctionalGroupsContextMenuProps>;

      // toExpand = false means "Contract Abbreviation"
      const shouldHide = hidden(params, false);
      expect(shouldHide).toBe(false);
    });

    it('should not hide Contract Abbreviation for a nucleotide component', () => {
      const { result } = renderHook(() => useFunctionalGroupEoc());
      const [, hidden] = result.current;

      const sgroup = new SGroup(SGroup.TYPES.SUP);
      sgroup.data.class = 'BASE';
      const mockFunctionalGroup = {
        name: '',
        isExpanded: true,
        relatedSGroupId: 1,
        relatedSGroup: sgroup,
      } as FunctionalGroup;

      const params: ItemEventParams<FunctionalGroupsContextMenuProps> = {
        props: {
          id: 'test',
          functionalGroups: [mockFunctionalGroup],
        },
      } as ItemEventParams<FunctionalGroupsContextMenuProps>;

      // toExpand = false means "Contract Abbreviation"
      const shouldHide = hidden(params, false);
      expect(shouldHide).toBe(false);
    });

    it('should hide Contract Abbreviation if any functional group in the list has empty name', () => {
      const { result } = renderHook(() => useFunctionalGroupEoc());
      const [, hidden] = result.current;

      const mockFunctionalGroup1 = {
        name: 'ABS',
        isExpanded: true,
        relatedSGroupId: 1,
      } as FunctionalGroup;

      const mockFunctionalGroup2 = {
        name: '',
        isExpanded: true,
        relatedSGroupId: 2,
      } as FunctionalGroup;

      const params: ItemEventParams<FunctionalGroupsContextMenuProps> = {
        props: {
          id: 'test',
          functionalGroups: [mockFunctionalGroup1, mockFunctionalGroup2],
        },
      } as ItemEventParams<FunctionalGroupsContextMenuProps>;

      // toExpand = false means "Contract Abbreviation"
      const shouldHide = hidden(params, false);
      expect(shouldHide).toBe(true);
    });

    it('should show Contract Abbreviation when group is already contracted', () => {
      const { result } = renderHook(() => useFunctionalGroupEoc());
      const [, hidden] = result.current;

      const mockFunctionalGroup = {
        name: 'ABS',
        isExpanded: false,
        relatedSGroupId: 1,
      } as FunctionalGroup;

      const params: ItemEventParams<FunctionalGroupsContextMenuProps> = {
        props: {
          id: 'test',
          functionalGroups: [mockFunctionalGroup],
        },
      } as ItemEventParams<FunctionalGroupsContextMenuProps>;

      // toExpand = false means "Contract Abbreviation"
      // Should be hidden because it's already contracted
      const shouldHide = hidden(params, false);
      expect(shouldHide).toBe(true);
    });

    it('should not affect Expand Abbreviation behavior', () => {
      const { result } = renderHook(() => useFunctionalGroupEoc());
      const [, hidden] = result.current;

      const mockFunctionalGroup = {
        name: '',
        isExpanded: false,
        relatedSGroupId: 1,
      } as FunctionalGroup;

      const params: ItemEventParams<FunctionalGroupsContextMenuProps> = {
        props: {
          id: 'test',
          functionalGroups: [mockFunctionalGroup],
        },
      } as ItemEventParams<FunctionalGroupsContextMenuProps>;

      // toExpand = true means "Expand Abbreviation"
      // Empty name should not affect expand operation
      const shouldHide = hidden(params, true);
      expect(shouldHide).toBe(false);
    });
  });

  describe('handler', () => {
    it.each([
      ['expanding', true],
      ['contracting', false],
    ])(
      'returns focus to the canvas after %s, so keyboard shortcuts keep working (#12954)',
      (_, shouldExpand) => {
        const { result } = renderHook(() => useFunctionalGroupEoc());
        const [handler] = result.current;

        handler(
          {
            props: {
              id: 'test',
              functionalGroups: [
                { relatedSGroupId: 1, isExpanded: !shouldExpand },
              ],
            },
          } as ItemEventParams<FunctionalGroupsContextMenuProps>,
          shouldExpand,
        );

        expect(editor.update).toHaveBeenCalled();
        expect(editor.focusCliparea).toHaveBeenCalled();
      },
    );
  });
});
