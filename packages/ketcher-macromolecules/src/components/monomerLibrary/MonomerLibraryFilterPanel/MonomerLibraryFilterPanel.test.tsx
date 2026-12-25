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

import { vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureAppStore } from 'state/store';
import { withThemeProvider } from 'src/testUtils/themeProvider';
import { loadMonomerLibrary, selectMonomerLibraryFilter } from 'state/library';
import { MonomerLibraryFilterPanel } from './MonomerLibraryFilterPanel';

const renderPanel = (onClose = vi.fn()) => {
  const store = configureAppStore();
  render(
    withThemeProvider(
      <Provider store={store}>
        <MonomerLibraryFilterPanel onClose={onClose} />
      </Provider>,
    ),
  );
  return store;
};

describe('MonomerLibraryFilterPanel — Tags control', () => {
  it('is not rendered when the library has no tags', () => {
    renderPanel();

    expect(screen.queryByTestId('filter-tag-trigger')).not.toBeInTheDocument();
  });

  it('is rendered once the library has a tagged monomer', () => {
    const store = configureAppStore();
    store.dispatch(
      loadMonomerLibrary([
        { props: { tags: ['My Library'] } },
      ] as unknown as Parameters<typeof loadMonomerLibrary>[0]),
    );
    render(
      withThemeProvider(
        <Provider store={store}>
          <MonomerLibraryFilterPanel onClose={vi.fn()} />
        </Provider>,
      ),
    );

    expect(screen.getByTestId('filter-tag-trigger')).toBeInTheDocument();
  });
});

describe('MonomerLibraryFilterPanel — Natural monomers requires Default library', () => {
  it('starts disabled and unchecked while Default library is unchecked', () => {
    renderPanel();

    const naturalCheckbox = screen.getByTestId(
      'filter-origin-natural-monomers',
    );
    expect(naturalCheckbox).toBeDisabled();
    expect(naturalCheckbox).not.toBeChecked();
  });

  it('re-enables once Default library is checked', () => {
    renderPanel();

    fireEvent.click(screen.getByTestId('filter-origin-default-library'));

    expect(
      screen.getByTestId('filter-origin-natural-monomers'),
    ).not.toBeDisabled();
  });

  it('re-disables and unchecks when Default library is unchecked again', () => {
    renderPanel();

    const defaultCheckbox = screen.getByTestId('filter-origin-default-library');
    const naturalCheckbox = screen.getByTestId(
      'filter-origin-natural-monomers',
    );
    fireEvent.click(defaultCheckbox);
    fireEvent.click(naturalCheckbox);
    fireEvent.click(defaultCheckbox);

    expect(naturalCheckbox).toBeDisabled();
    expect(naturalCheckbox).not.toBeChecked();
  });
});

describe('MonomerLibraryFilterPanel — Recently created requires Custom library', () => {
  it('starts disabled and unchecked while Custom library is unchecked', () => {
    renderPanel();

    const recentCheckbox = screen.getByTestId('filter-origin-recently-created');
    expect(recentCheckbox).toBeDisabled();
    expect(recentCheckbox).not.toBeChecked();
  });

  it('re-enables once Custom library is checked', () => {
    renderPanel();

    fireEvent.click(screen.getByTestId('filter-origin-custom-library'));

    expect(
      screen.getByTestId('filter-origin-recently-created'),
    ).not.toBeDisabled();
  });

  it('re-disables and unchecks when Custom library is unchecked again', () => {
    renderPanel();

    const customCheckbox = screen.getByTestId('filter-origin-custom-library');
    const recentCheckbox = screen.getByTestId('filter-origin-recently-created');
    fireEvent.click(customCheckbox);
    fireEvent.click(recentCheckbox);
    fireEvent.click(customCheckbox);

    expect(recentCheckbox).toBeDisabled();
    expect(recentCheckbox).not.toBeChecked();
  });
});

describe('MonomerLibraryFilterPanel — Apply filters / Reset to Default', () => {
  it('does not apply a checked control until "Apply filters" is clicked', () => {
    const store = renderPanel();

    fireEvent.click(screen.getByTestId('filter-origin-custom-library'));
    expect(selectMonomerLibraryFilter(store.getState()).customLibrary).toBe(
      false,
    );

    fireEvent.click(screen.getByTestId('monomer-library-filter-apply'));
    expect(selectMonomerLibraryFilter(store.getState()).customLibrary).toBe(
      true,
    );
  });

  it('immediately resets every control to default and closes the panel', () => {
    const onClose = vi.fn();
    const store = renderPanel(onClose);

    fireEvent.click(screen.getByTestId('filter-origin-custom-library'));
    fireEvent.click(screen.getByTestId('monomer-library-filter-apply'));
    expect(selectMonomerLibraryFilter(store.getState()).customLibrary).toBe(
      true,
    );

    fireEvent.click(screen.getByTestId('monomer-library-filter-reset'));

    expect(selectMonomerLibraryFilter(store.getState()).customLibrary).toBe(
      false,
    );
    expect(onClose).toHaveBeenCalled();
  });
});
