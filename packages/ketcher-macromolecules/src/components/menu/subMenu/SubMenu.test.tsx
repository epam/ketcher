import { vi } from 'vitest';
import { withThemeAndStoreProvider } from 'src/testUtils/storeProviders';

/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react';
import { Subscription } from 'subscription';
import { ThemeProvider } from '@emotion/react';
import { createTheme } from '@mui/material/styles';
import { Provider as StoreProvider } from 'react-redux';
import { Menu, MenuContext } from 'components/menu';
import { configureAppStore } from 'state';
import { defaultTheme } from 'theming/defaultTheme';

const mockClickHandler = vi.fn();
const MOCK_NAME = 'select-lasso';

const mockValue = {
  activate: mockClickHandler,
  isActive: (itemKey) => itemKey === MOCK_NAME,
};

const mockMenuItems = [
  <Menu.Item key="help" itemId="help" />,
  <Menu.Item key="settings" itemId="settings" />,
  <Menu.Item key="undo" itemId="undo" />,
];

const selectionMenuItems = [
  <Menu.Item
    key="select-rectangle"
    itemId="select-rectangle"
    testId="select-rectangle"
  />,
  <Menu.Item key="select-lasso" itemId="select-lasso" testId="select-lasso" />,
];

const mockSubMenu = () => {
  return (
    <MenuContext.Provider value={mockValue}>
      <Menu.Submenu vertical>{...mockMenuItems}</Menu.Submenu>
    </MenuContext.Provider>
  );
};

const selectionSubMenu = (activeItem?: string, openOnlyWhenActive = true) => {
  return (
    <MenuContext.Provider
      value={{
        activate: mockClickHandler,
        isActive: (itemKey) => itemKey === activeItem,
      }}
    >
      <Menu.Submenu
        needOpenByMenuItemClick={true}
        openByMenuItemClickOnlyWhenActive={openOnlyWhenActive}
      >
        {...selectionMenuItems}
      </Menu.Submenu>
    </MenuContext.Provider>
  );
};

describe('Test SubMenu component', () => {
  beforeEach(() => {
    mockClickHandler.mockClear();
    const ketcherRoot = document.createElement('div');
    ketcherRoot.className = 'Ketcher-polymer-editor-root';
    document.body.appendChild(ketcherRoot);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('should be rendered without crashing', () => {
    const { asFragment } = render(withThemeAndStoreProvider(mockSubMenu()));
    expect(asFragment).toMatchSnapshot();
  });

  it('should call provided callback when header icon is clicked', () => {
    render(withThemeAndStoreProvider(mockSubMenu()));
    const button = screen.getByRole('button');
    fireEvent.click(button);
    expect(mockClickHandler).toHaveBeenCalled();
  });

  it('should render opened dropdown above toolbar overlays', () => {
    const customOverlayZIndex = 321;
    const customTheme = {
      ...createTheme(),
      ketcher: {
        ...defaultTheme,
        zIndex: {
          ...defaultTheme.zIndex,
          overlay: customOverlayZIndex,
        },
      },
    };

    render(
      <ThemeProvider theme={customTheme}>
        <StoreProvider store={configureAppStore()}>
          {mockSubMenu()}
        </StoreProvider>
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByTestId('dropdown-expand'));

    const dropdown = screen.getByTestId('multi-tool-dropdown');
    const collapse = dropdown.closest('.MuiCollapse-root');

    expect(collapse).not.toBeNull();
    expect(collapse).toHaveStyle(`z-index: ${customOverlayZIndex}`);
  });

  describe('closes the opened dropdown on canvas actions (#4412)', () => {
    const renderOpenedSubMenu = () => {
      const startNewSequence = new Subscription();
      const modelChange = new Subscription();
      const store = configureAppStore({
        editor: { editor: { events: { startNewSequence, modelChange } } },
      });

      render(
        <ThemeProvider theme={{ ...createTheme(), ketcher: defaultTheme }}>
          <StoreProvider store={store}>{mockSubMenu()}</StoreProvider>
        </ThemeProvider>,
      );
      fireEvent.click(screen.getByTestId('dropdown-expand'));
      expect(screen.getByTestId('multi-tool-dropdown')).toBeInTheDocument();

      return { startNewSequence, modelChange };
    };

    it('on a canvas change, such as typing or editing a sequence', async () => {
      const { modelChange } = renderOpenedSubMenu();

      act(() => {
        modelChange.dispatch();
      });

      await waitFor(() =>
        expect(
          screen.queryByTestId('multi-tool-dropdown'),
        ).not.toBeInTheDocument(),
      );
    });

    it('on the "Start new sequence" action', async () => {
      const { startNewSequence } = renderOpenedSubMenu();

      act(() => {
        startNewSequence.dispatch({});
      });

      await waitFor(() =>
        expect(
          screen.queryByTestId('multi-tool-dropdown'),
        ).not.toBeInTheDocument(),
      );
    });
  });

  it('should activate the selection tool without opening its dropdown when inactive', () => {
    render(withThemeAndStoreProvider(selectionSubMenu()));

    fireEvent.click(screen.getByTestId('select-rectangle'));

    expect(mockClickHandler).toHaveBeenCalledWith('select-rectangle');
    expect(screen.queryByTestId('multi-tool-dropdown')).toBeNull();
  });

  it('should open the selection dropdown when its active tool is clicked', () => {
    render(withThemeAndStoreProvider(selectionSubMenu('select-rectangle')));

    fireEvent.click(screen.getByTestId('select-rectangle'));

    expect(screen.getByTestId('multi-tool-dropdown')).toBeInTheDocument();
  });

  it('should preserve menu-item dropdown behavior when active-only opening is disabled', () => {
    render(withThemeAndStoreProvider(selectionSubMenu(undefined, false)));

    fireEvent.click(screen.getByTestId('select-rectangle'));

    expect(screen.getByTestId('multi-tool-dropdown')).toBeInTheDocument();
  });
});
