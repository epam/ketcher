import { fireEvent, render, screen } from '@testing-library/react';
import ManageSettingsMenu from '../ManageSettingsMenu';

describe('ManageSettingsMenu', () => {
  it.each(['acs', 'rsc', 'wiley', 'thieme'])(
    'loads the %s journal style and closes',
    (name) => {
      const onLoadPreset = vi.fn();
      render(
        <ManageSettingsMenu
          onResetToDefault={vi.fn()}
          onLoadPreset={onLoadPreset}
          onSave={vi.fn()}
          onLoad={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByTestId('manage-settings-button'));
      fireEvent.mouseEnter(screen.getByTestId('reset-to-submenu-trigger'));
      fireEvent.click(screen.getByTestId(`reset-to-${name}-button`));

      expect(onLoadPreset).toHaveBeenCalledExactlyOnceWith(name);
      expect(screen.queryByTestId('reset-to-submenu-trigger')).toBeNull();
    },
  );
});
