import {
  ARRANGEMENTS,
  type Arrangement,
  fromArrangement,
  getLeastPieces,
  getPieces,
  ketcherProvider,
} from 'ketcher-core';
import { Item, Submenu } from 'react-contexify';
import { useTranslation } from 'react-i18next';
import { useAppContext } from 'src/hooks';
import type Editor from 'src/script/editor';
import styles from '../ContextMenu.module.less';
import type { ContextMenuProps, MenuItemsProps } from '../contextMenu.types';

/** Puts selected molecules, arrows and texts in line. */
function AlignMenuItem(props: Readonly<MenuItemsProps<ContextMenuProps>>) {
  const { t } = useTranslation(['components']);
  const { ketcherId } = useAppContext();
  const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;
  const selection = editor.selection() ?? {};
  const pieceCount = getPieces(editor.struct(), selection).length;
  if (pieceCount < 2 || editor.isMonomerCreationWizardActive) {
    return null;
  }

  const arrange = (how: Arrangement) => {
    editor.update(fromArrangement(editor.render.ctab, selection, how));
    editor.rotateController.rerender();
    editor.focusCliparea();
  };

  return (
    <Submenu
      {...props}
      data-testid="Align-option"
      label={t('components:contextMenu.alignMenu')}
      className={styles.subMenu}
    >
      {ARRANGEMENTS.map((how) => (
        <Item
          key={how}
          data-testid={`Align ${how}-option`}
          disabled={pieceCount < getLeastPieces(how)}
          onClick={() => arrange(how)}
        >
          <span>{t(`components:contextMenu.align.${how}`)}</span>
        </Item>
      ))}
    </Submenu>
  );
}

export default AlignMenuItem;
