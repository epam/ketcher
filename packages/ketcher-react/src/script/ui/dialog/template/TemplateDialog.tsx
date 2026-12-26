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
  type FC,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  memo,
} from 'react';
import { connect, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import TemplateTable, { type Template } from './TemplateTable';
import {
  changeFilter,
  changeGroup,
  deleteTmpl,
  editTmpl,
  selectTmpl,
  changeTab,
} from '../../state/templates';
import { filterLib, filterFGLib, greekify } from '../../utils';
import Accordion from '@mui/material/Accordion';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';

import { Dialog } from '../../views/components';
import Input from '../../component/form/Input/Input';
import { SaveButton } from '../../component/view/savebutton';
import { KetcherLogger, type RenderOptions } from 'ketcher-core';
import {
  getSkippedTemplatesWarning,
  getTemplateLibrarySdf,
} from './templateLibrarySdf';
import classes from './template-lib.module.less';
import accordionClasses from '../../../../components/Accordion/Accordion.module.less';
import { createSelector } from 'reselect';
import { omit } from 'lodash/fp';
import { onAction } from '../../state';
import { functionalGroupsSelector } from '../../state/functionalGroups/selectors';
import { saltsAndSolventsSelector } from '../../state/saltsAndSolvents/selectors';
import EmptySearchResult from '../../../ui/dialog/template/EmptySearchResult';
import { showSnackbarNotification } from '../../state/notifications';
import type { AppDispatch } from '../../state/hooks';

import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import useSaltsAndSolvents from './useSaltsAndSolvets';
import { Icon } from 'components';
import { useAppContext } from '../../../../hooks';
import clsx from 'clsx';

const MemoizedTemplateTable = memo(TemplateTable);

function TabPanel(props) {
  const { children, value, index, ...other } = props;
  return (
    <div
      className={classes.tabPanel}
      role="tabpanel"
      id={`scrollable-auto-tabpanel-${index}`}
      aria-labelledby={`scrollable-auto-tab-${index}`}
      {...other}
    >
      {value === index && children}
    </div>
  );
}

function a11yProps(index) {
  return {
    id: `scrollable-auto-tab-${index}`,
    'aria-controls': `scrollable-auto-tabpanel-${index}`,
  };
}

interface TemplateLibProps {
  filter: string;
  group: string;
  lib: Array<Template>;
  selected: Template | null;
  tab: number;
  saltsAndSolvents: Template[];
  renderOptions?: RenderOptions;
  isMonomerCreationWizardActive?: boolean;
}

interface TemplateLibCallProps {
  onAttach: (tmpl: Template) => void;
  onCancel: () => void;
  onChangeGroup: (group: string) => void;
  onDelete: (tmpl: Template) => void;
  onFilter: (filter: string) => void;
  onOk: (result: unknown) => void;
  onSelect: (tmpl: Template | null) => void;
  onTabChange: (tab: number) => void;
  functionalGroups: Template[];
}

type Props = TemplateLibProps & TemplateLibCallProps;

interface TemplateDialogStoreState {
  templates: Pick<
    TemplateLibProps,
    'filter' | 'group' | 'lib' | 'selected' | 'tab'
  > & { attach: Record<string, unknown> };
  editor?: {
    render?: { options?: RenderOptions };
    isMonomerCreationWizardActive?: boolean;
  };
}

enum TemplateTabs {
  TemplateLibrary = 0,
  FunctionalGroupLibrary = 1,
  SaltsAndSolvents = 2,
}

const filterLibSelector = createSelector(
  (props: Props) => props.lib,
  (props: Props) => props.filter,
  filterLib,
);

const FUNCTIONAL_GROUPS = 'Functional Groups';

const HeaderContent = () => {
  const { t } = useTranslation('dialogs');
  return (
    <div className={classes.dialogHeader}>
      <Icon name="template-dialog" />
      <span>{t('toolbox.templateLibrary.title')}</span>
    </div>
  );
};

const FooterContent = ({
  getData,
  tab,
  isMonomerCreationWizardActive,
  onError,
}) => {
  const { t } = useTranslation('dialogs');
  const clickToAddToCanvas = (
    <span data-testid="add-to-canvas-button">
      {t('toolbox.templateLibrary.clickToAddToCanvas')}
    </span>
  );

  // Determine filename based on tab
  let filename: string;
  if (tab === TemplateTabs.TemplateLibrary) {
    filename = 'ketcher-tmpls.sdf';
  } else if (tab === TemplateTabs.FunctionalGroupLibrary) {
    filename = 'ketcher-fg-tmpls.sdf';
  } else {
    filename = 'ketcher-salts-solvents.sdf';
  }

  return (
    <div
      style={{
        flexGrow: 1,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <SaveButton
        key="save-to-SDF"
        getData={getData}
        className={clsx(
          classes.saveButton,
          isMonomerCreationWizardActive && classes.disabled,
        )}
        testId="save-to-sdf-button"
        filename={filename}
        disabled={isMonomerCreationWizardActive}
        onError={onError}
      >
        {t('toolbox.templateLibrary.saveToSdf')}
      </SaveButton>
      {clickToAddToCanvas}
    </div>
  );
};

const EMPTY_TEMPLATES: ReadonlyArray<Template> = [];

export const TemplateDialog: FC<Props> = (props) => {
  const {
    filter,
    onFilter,
    onTabChange,
    onChangeGroup,
    tab,
    functionalGroups,
    lib: templateLib,
    saltsAndSolvents,
    onSelect,
    isMonomerCreationWizardActive = false,
    ...rest
  } = props;

  const dispatch = useDispatch();
  const { t } = useTranslation('dialogs');
  const { ketcherId } = useAppContext();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [expandedAccordions, setExpandedAccordions] = useState<string[]>([
    props.group,
  ]);
  const filteredSaltsAndSolvents = useSaltsAndSolvents(
    saltsAndSolvents,
    filter,
  );
  const filteredFG = useMemo(
    () => filterFGLib(functionalGroups, filter)[FUNCTIONAL_GROUPS],
    [functionalGroups, filter],
  );

  const filteredTemplateLib = filterLibSelector(props);

  const activeTab =
    isMonomerCreationWizardActive && tab === TemplateTabs.FunctionalGroupLibrary
      ? TemplateTabs.TemplateLibrary
      : tab;

  useEffect(() => {
    searchInputRef.current?.focus();
    onSelect(null);
  }, [activeTab, onSelect]);

  const handleAccordionChange = (accordion) => (_, isExpanded) => {
    setExpandedAccordions((prevAccordions) =>
      isExpanded
        ? [...prevAccordions, accordion]
        : prevAccordions.filter(
            (expandedAccordion) => expandedAccordion !== accordion,
          ),
    );
  };

  const handleTabChange = (value) => {
    onTabChange(value);
  };

  const getData = useCallback(async () => {
    const serializerMapper = {
      [TemplateTabs.TemplateLibrary]: templateLib,
      [TemplateTabs.FunctionalGroupLibrary]: functionalGroups,
      [TemplateTabs.SaltsAndSolvents]: saltsAndSolvents,
    };
    const items = serializerMapper[activeTab];
    const { sdf, skipped } = await getTemplateLibrarySdf(ketcherId, items);

    if (skipped.length > 0) {
      dispatch(
        showSnackbarNotification(
          getSkippedTemplatesWarning(t, skipped, items.length),
        ),
      );
    }

    // Empty when every item was skipped, so no empty file is saved
    return sdf;
  }, [
    activeTab,
    ketcherId,
    templateLib,
    functionalGroups,
    saltsAndSolvents,
    dispatch,
    t,
  ]);

  const onSaveError = useCallback(
    (err: unknown) => {
      KetcherLogger.error(
        'TemplateDialog.tsx::TemplateDialog::onSaveError',
        err,
      );
      dispatch(
        showSnackbarNotification(t('toolbox.templateLibrary.exportFailed')),
      );
    },
    [dispatch, t],
  );

  // Recreate selection handler only when upstream callbacks change.
  const select = useCallback(
    (tmpl: Template): void => {
      onChangeGroup(tmpl.props.group);
      onSelect(tmpl);
    },
    [onChangeGroup, onSelect],
  );

  // Memoize group names to avoid Object.keys call on every render
  const groupNames = useMemo(
    () => Object.keys(filteredTemplateLib),
    [filteredTemplateLib],
  );

  return (
    <Dialog
      headerContent={<HeaderContent />}
      footerContent={
        <FooterContent
          tab={activeTab}
          getData={getData}
          isMonomerCreationWizardActive={isMonomerCreationWizardActive}
          onError={onSaveError}
        />
      }
      className={`${classes.dialog_body}`}
      params={omit(['group'], rest)}
      buttons={[]}
      needMargin={false}
    >
      <div className={classes.inputContainer}>
        <Input
          ref={searchInputRef}
          className={classes.input}
          type="search"
          value={filter}
          onChange={(value) => onFilter(value as string)}
          placeholder={t('toolbox.templateLibrary.searchPlaceholder')}
          isFocused={true}
          data-testid="template-search-input"
        />
        <Icon name="search" className={classes.searchIcon} />
      </div>
      <Tabs
        value={activeTab}
        onChange={(_, value) => handleTabChange(value)}
        className={classes.tabs}
      >
        <Tab
          label={t('toolbox.templateLibrary.tabTemplateLibrary')}
          data-testid="template-library-tab"
          {...a11yProps(TemplateTabs.TemplateLibrary)}
        />
        <Tab
          label={t('toolbox.templateLibrary.tabFunctionalGroups')}
          data-testid="functional-groups-tab"
          disabled={isMonomerCreationWizardActive}
          className={clsx(isMonomerCreationWizardActive && classes.disabled)}
          {...a11yProps(TemplateTabs.FunctionalGroupLibrary)}
        />
        <Tab
          label={t('toolbox.templateLibrary.tabSaltsAndSolvents')}
          data-testid="salts-and-solvents-tab"
          {...a11yProps(TemplateTabs.SaltsAndSolvents)}
        />
      </Tabs>
      <div className={classes.tabsContent}>
        <TabPanel value={activeTab} index={TemplateTabs.TemplateLibrary}>
          <div>
            {groupNames.length > 0 ? (
              groupNames.map((groupName) => {
                const shouldGroupBeRended =
                  expandedAccordions.includes(groupName);
                return (
                  <Accordion
                    className={accordionClasses.accordion}
                    square={true}
                    key={groupName}
                    onChange={handleAccordionChange(groupName)}
                    expanded={shouldGroupBeRended}
                  >
                    <AccordionSummary
                      className={classes.accordionSummary}
                      data-testid={`${groupName}-accordion-item`}
                      expandIcon={
                        <Icon
                          className={accordionClasses.expandIcon}
                          name="chevron"
                        />
                      }
                    >
                      <Icon
                        name="elements-group"
                        className={classes.groupIcon}
                      />
                      {`${greekify(groupName)} (${
                        filteredTemplateLib[groupName].length
                      })`}
                    </AccordionSummary>
                    <AccordionDetails>
                      <MemoizedTemplateTable
                        templates={
                          shouldGroupBeRended
                            ? filteredTemplateLib[groupName]
                            : EMPTY_TEMPLATES
                        }
                        onSelect={select}
                        selected={props.selected}
                        onDelete={props.onDelete}
                        onAttach={props.onAttach}
                        renderOptions={props.renderOptions}
                      />
                    </AccordionDetails>
                  </Accordion>
                );
              })
            ) : (
              <div className={classes.resultsContainer}>
                <EmptySearchResult
                  textInfo={t('toolbox.templateLibrary.noItemsFound')}
                />
              </div>
            )}
          </div>
        </TabPanel>
        <TabPanel value={activeTab} index={TemplateTabs.FunctionalGroupLibrary}>
          {filteredFG?.length ? (
            <div className={classes.resultsContainer}>
              <MemoizedTemplateTable
                titleRows={1}
                templates={filteredFG}
                onSelect={select}
                selected={props.selected}
                renderOptions={props.renderOptions}
              />
            </div>
          ) : (
            <div className={classes.resultsContainer}>
              <EmptySearchResult
                textInfo={t('toolbox.templateLibrary.noItemsFound')}
              />
            </div>
          )}
        </TabPanel>
        <TabPanel value={activeTab} index={TemplateTabs.SaltsAndSolvents}>
          {filteredSaltsAndSolvents?.length ? (
            <div className={classes.resultsContainer}>
              <MemoizedTemplateTable
                titleRows={1}
                templates={filteredSaltsAndSolvents}
                onSelect={select}
                selected={props.selected}
                renderOptions={props.renderOptions}
              />
            </div>
          ) : (
            <div className={classes.resultsContainer}>
              <EmptySearchResult
                textInfo={t('toolbox.templateLibrary.noItemsFound')}
              />
            </div>
          )}
        </TabPanel>
      </div>
    </Dialog>
  );
};

const selectTemplate = (template, props, dispatch) => {
  dispatch(selectTmpl(null));
  if (!template) {
    return;
  }
  dispatch(changeFilter(''));
  dispatch(selectTmpl(template));
  dispatch(onAction({ tool: 'template', opts: template }));
  props.onOk(template);
};

const onModalClose = (props, dispatch) => {
  dispatch(changeFilter(''));
  props.onCancel();
};

export default connect(
  (store: TemplateDialogStoreState) => ({
    ...omit(['attach'], store.templates),
    renderOptions: store.editor?.render?.options,
    functionalGroups: functionalGroupsSelector(store),
    saltsAndSolvents: saltsAndSolventsSelector(store),
    isMonomerCreationWizardActive: store.editor?.isMonomerCreationWizardActive,
  }),
  (dispatch: AppDispatch, props: Props) => ({
    onFilter: (filter) => dispatch(changeFilter(filter)),
    onTabChange: (tab) => dispatch(changeTab(tab)),
    onSelect: (tmpl) => selectTemplate(tmpl, props, dispatch),
    onChangeGroup: (group) => dispatch(changeGroup(group)),
    onAttach: (tmpl) => dispatch(editTmpl(tmpl)),
    onCancel: () => onModalClose(props, dispatch),
    onDelete: (tmpl) => dispatch(deleteTmpl(tmpl)),
  }),
)(TemplateDialog);
