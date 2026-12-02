import type {
  MacromoleculeContextMenuProps,
  MenuItemsProps,
} from '../contextMenu.types';
import { Item } from 'react-contexify';
import { useTranslation } from 'react-i18next';
import MenuSeparator from '../MenuSeparator';
import useMonomerExpansionHandlers, {
  canExpandMonomer,
} from '../hooks/useMonomerExpansionHandlers';
import useRemoveGrouping from '../hooks/useRemoveGrouping';
import {
  fromFragmentDeletion,
  isAmbiguousMonomerLibraryItem,
  ketcherProvider,
  KetcherFunctionality,
  MonomerMicromolecule,
  provideEditorInstance,
} from 'ketcher-core';
import { useAppContext, useIsFunctionalityDisabled } from 'src/hooks';
import type Editor from 'src/script/editor';

const MacromoleculeMenuItems = (
  props: MenuItemsProps<MacromoleculeContextMenuProps>,
) => {
  const { t } = useTranslation(['components', 'common']);
  const { ketcherId } = useAppContext();
  const [action, hidden] = useMonomerExpansionHandlers();
  const removeGroupingHandler = useRemoveGrouping();
  const isExpandMonomersDisabled = useIsFunctionalityDisabled(
    KetcherFunctionality.ExpandMonomers,
  );

  const functionalGroups = props.propsFromTrigger?.functionalGroups;
  const totalMonomerCount = props.propsFromTrigger?.totalMonomerCount ?? 0;
  const hasNonMonomerStructure =
    props.propsFromTrigger?.hasNonMonomerStructure ?? false;

  const sgroup = functionalGroups?.[0]?.relatedSGroup;
  const areMultipleMonomersSelected = (functionalGroups?.length ?? 0) > 1;

  const expandingDisabled =
    functionalGroups?.every((fg) => !canExpandMonomer(fg)) ?? false;

  const expandText = areMultipleMonomersSelected
    ? 'Expand monomers'
    : 'Expand monomer';
  const collapseText = areMultipleMonomersSelected
    ? 'Collapse monomers'
    : 'Collapse monomer';
  const expandLabel = areMultipleMonomersSelected
    ? t('components:contextMenu.expandMonomers')
    : t('components:contextMenu.expandMonomer');
  const collapseLabel = areMultipleMonomersSelected
    ? t('components:contextMenu.collapseMonomers')
    : t('components:contextMenu.collapseMonomer');

  const unknownOrAmbiguousMonomer =
    !(sgroup instanceof MonomerMicromolecule) ||
    isAmbiguousMonomerLibraryItem(sgroup.monomer.monomerItem) ||
    sgroup.monomer.monomerItem.props.unresolved;

  // "Edit Monomer" is disabled when more than one monomer is in context, or the
  // sgroup is invalid/ambiguous/unresolved.
  const editMonomerDisabled =
    areMultipleMonomersSelected || unknownOrAmbiguousMonomer;

  // "Create Monomer" is visible only when the selection is continuous and
  // contains multiple monomers, or exactly one monomer plus a non-monomer chemical structure.
  const isContinuous = props.propsFromTrigger?.isContinuous ?? false;
  const createMonomerVisible =
    isContinuous &&
    (areMultipleMonomersSelected ||
      ((functionalGroups?.length ?? 0) === 1 && hasNonMonomerStructure));

  // Monomer code for "Edit All [code] (n)" label.
  const monomerCode =
    sgroup instanceof MonomerMicromolecule
      ? sgroup.monomer.monomerItem.label
      : '';

  const handleCreateMonomer = () => {
    const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;
    const selection = editor.selection();

    if (!selection) {
      return;
    }

    // Use the selected atoms to derive the final bonds that include
    // inter-monomer connecting bonds
    const selectedAtoms = selection.atoms ?? [];
    const finalBonds: number[] = [];

    editor.struct().bonds.forEach((bond, bondId) => {
      if (
        selectedAtoms.includes(bond.begin) &&
        selectedAtoms.includes(bond.end)
      ) {
        finalBonds.push(bondId);
      }
    });

    editor.openMonomerCreationWizard({
      atoms: selectedAtoms,
      bonds: finalBonds,
      rxnArrows: [],
      rxnPluses: [],
      texts: [],
      rgroupAttachmentPoints: [],
    });
  };

  const handleEdit = async (shouldEditAllInstances = false) => {
    // Reachable from molecules mode before macromolecules mode has loaded the library.
    await provideEditorInstance()?.ensureDefaultMonomersLibraryLoaded();

    const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;
    const sgroupIds = (functionalGroups ?? []).map((fg) => fg.relatedSGroupId);

    editor.openEditMonomerWizard(sgroupIds, shouldEditAllInstances);
  };

  const handleEditAll = async () => {
    const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;

    try {
      await editor?.event.confirm.dispatch({
        title: t('components:contextMenu.editingMonomersTitle'),
        text: t('components:contextMenu.editingMonomersQuestion', {
          count: totalMonomerCount,
        }),
        okButtonLabel: t('common:button.yes'),
      });
      // Promise resolves when the user clicks OK; do nothing on Cancel (caught below).
      await handleEdit(true);
    } catch {
      // User clicked Cancel — no action needed.
    }
  };

  const handleDelete = () => {
    const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;
    const molecule = editor.render.ctab;

    // When nothing is selected, fall back to deleting the right-clicked monomer
    // SGroups (passed via context menu props) instead of an empty selection.
    const activeSelection = editor.selection();
    const itemsToDelete = activeSelection ?? {
      sgroups: functionalGroups?.map((fg) => fg.relatedSGroupId) ?? [],
    };

    const action = fromFragmentDeletion(molecule, itemsToDelete);
    editor.update(action);
    editor.selection(null);
    editor.focusCliparea();
  };

  /**
  Apply / remove hover highlight on all canvas instances of the same monomer code.
  */
  const setEditAllHover = (isHovering: boolean) => {
    const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;
    const render = editor.render;
    render.ctab.sgroups.forEach((reSGroup, sgId) => {
      const sg = render.ctab.molecule.sgroups.get(sgId);
      if (
        sg instanceof MonomerMicromolecule &&
        sg.monomer.monomerItem.label === monomerCode
      ) {
        reSGroup.setHover(isHovering, render);
      }
    });
  };

  return (
    <>
      {/* Group 1: Expand / Collapse + Remove Grouping */}
      <Item
        {...props}
        data-testid={`${expandText}-option`}
        hidden={(params) => isExpandMonomersDisabled || hidden(params, true)}
        onClick={(params) => action(params, true)}
        disabled={expandingDisabled}
      >
        {expandLabel}
      </Item>
      <Item
        {...props}
        data-testid={`${collapseText}-option`}
        hidden={(params) => hidden(params, false)}
        onClick={(params) => action(params, false)}
      >
        {collapseLabel}
      </Item>
      <Item
        {...props}
        data-testid="Remove Grouping-option"
        onClick={removeGroupingHandler}
        disabled={unknownOrAmbiguousMonomer}
        title={
          unknownOrAmbiguousMonomer
            ? t('components:contextMenu.cannotEditUnknownMonomer')
            : undefined
        }
      >
        {t('components:contextMenu.removeGrouping')}
      </Item>

      <MenuSeparator />

      {/* Group 2: Create Monomer (conditional) */}
      {createMonomerVisible && (
        <>
          <Item
            {...props}
            data-testid="Create Monomer-option"
            onClick={handleCreateMonomer}
          >
            {t('components:contextMenu.createMonomerItem')}
          </Item>
          <MenuSeparator />
        </>
      )}

      {/* Group 3: Edit Monomer / Edit All */}
      <Item
        {...props}
        data-testid="Edit Monomer-option"
        onClick={() => handleEdit()}
        disabled={editMonomerDisabled}
        title={
          editMonomerDisabled
            ? t('components:contextMenu.selectSingleMonomerToEdit')
            : undefined
        }
      >
        {t('components:contextMenu.editMonomer')}
      </Item>
      <Item
        {...props}
        data-testid="Edit All-option"
        onClick={handleEditAll}
        onMouseEnter={() => setEditAllHover(true)}
        onMouseLeave={() => setEditAllHover(false)}
        disabled={unknownOrAmbiguousMonomer}
        title={
          unknownOrAmbiguousMonomer
            ? t('components:contextMenu.cannotEditUnknownMonomer')
            : undefined
        }
      >
        {t('components:contextMenu.editAllMonomers', {
          code: monomerCode,
          count: totalMonomerCount,
        })}
      </Item>

      <MenuSeparator />

      {/* Group 4: Delete */}
      <Item
        {...props}
        data-testid="Delete Monomer-option"
        onClick={handleDelete}
      >
        {t('common:delete')}
      </Item>
    </>
  );
};

export default MacromoleculeMenuItems;
