import { Item } from 'react-contexify';
import { useTranslation } from 'react-i18next';
import { ketcherProvider } from 'ketcher-core';
import { useAppContext } from 'src/hooks';
import type Editor from 'src/script/editor';
import type {
  MacromoleculeContextMenuProps,
  MenuItemsProps,
  SelectionContextMenuProps,
} from '../contextMenu.types';

type Props = MenuItemsProps<
  MacromoleculeContextMenuProps | SelectionContextMenuProps
>;

const RnaPresetMenuItems = (props: Props) => {
  const { t } = useTranslation('components');
  const { ketcherId } = useAppContext();
  const menu = props.propsFromTrigger?.rnaPresetMenu;
  if (!menu) return null;

  const handleOpen = (mode: 'create' | 'instance' | 'all') => {
    const request = menu.getRequest(mode);
    if (!request) return;
    const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;
    editor.openRnaPresetCreationWizard(request);
  };

  return menu.recognition.sourcePreset ? (
    <>
      <Item
        {...props}
        data-testid="edit_preset_instance"
        onClick={() => handleOpen('instance')}
      >
        {t('contextMenu.editInstanceOfPreset')}
      </Item>
      <Item
        {...props}
        data-testid="edit_all_preset_instances"
        onClick={() => handleOpen('all')}
      >
        {t('contextMenu.editAllInstancesOfPreset')}
      </Item>
    </>
  ) : (
    <Item
      {...props}
      data-testid="create_preset"
      onClick={() => handleOpen('create')}
    >
      {t('contextMenu.createPreset')}
    </Item>
  );
};

export default RnaPresetMenuItems;
