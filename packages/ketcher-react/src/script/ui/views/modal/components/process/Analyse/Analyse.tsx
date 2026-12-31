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

import { FormulaInput, FrozenInput, PolymerValues } from './components';
import { getPolymerChains, type PolymerChain } from 'ketcher-core';

import { type ReactElement, useEffect, useMemo, useState } from 'react';
import type { Action } from 'redux';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';
import type { ThunkDispatch } from 'redux-thunk';
import { range } from 'lodash/fp';
import { Dialog } from '../../../../components';
import type { DialogParams } from '../../../../../../../components/Dialog/Dialog';
import { analyse } from '../../../../../state/server';
import { changeRound } from '../../../../../state/options';
import Select from '../../../../../component/form/Select';
import { getSelectOptionsFromSchema } from '../../../../../utils';
import type {
  AnalyseRoundName,
  AnalyseValues,
  StoreState,
} from '../../../../../state/store.types';
import classes from './Analyse.module.less';

interface RoundSettings {
  roundWeight: number | string;
  roundMass: number | string;
  roundElAnalysis: number | string;
}

interface AnalyseItem {
  name: string;
  nameKey: string;
  key: string;
  round?: AnalyseRoundName;
  withSelector: boolean;
}

interface AnalyseDialogProps extends DialogParams {
  values: AnalyseValues | null;
  round: RoundSettings;
  loading: boolean;
  getChains: () => PolymerChain[];
}

interface AnalyseDialogCallProps {
  onAnalyse: () => void;
  onChangeRound: (roundName: AnalyseRoundName, value: string) => void;
}

type Props = AnalyseDialogProps & AnalyseDialogCallProps;

function roundOff(value: string | number, round: number): string {
  return typeof value === 'number'
    ? value.toFixed(round)
    : value
        .split(/(\d*\.\d+)/)
        .map((part, index) => (index % 2 === 1 ? (+part).toFixed(round) : part))
        .join('');
}

const DECIMAL_PLACES_ENUM_NAMES = range(0, 8).map(
  (n) => `common:decimalPlaces.n${n}`,
);

const analyseItems: AnalyseItem[] = [
  {
    name: 'Chemical Formula',
    nameKey: 'process.analyse.chemicalFormula',
    key: 'gross',
    withSelector: false,
  },
  {
    name: 'Molecular Weight',
    nameKey: 'process.analyse.molecularWeight',
    key: 'molecular-weight',
    round: 'roundWeight',
    withSelector: true,
  },
  {
    name: 'Exact Mass',
    nameKey: 'process.analyse.exactMass',
    key: 'monoisotopic-mass',
    round: 'roundMass',
    withSelector: true,
  },
  {
    name: 'Elemental Analysis',
    nameKey: 'process.analyse.elementalAnalysis',
    key: 'mass-composition',
    round: 'roundElAnalysis',
    withSelector: false,
  },
];

function renderInputComponent(
  item: AnalyseItem,
  values: AnalyseValues | null,
  isLoading: boolean,
  round: RoundSettings,
): ReactElement {
  if (item.key === 'gross') {
    return (
      <FormulaInput
        value={values && !isLoading ? (values[item.key] as string) || '' : ''}
        contentEditable={false}
      />
    );
  }

  if (item.key === 'mass-composition') {
    return (
      <textarea
        readOnly
        value={
          values && !isLoading && item.round
            ? roundOff(
                values[item.key] as string | number,
                Number(round[item.round]),
              )
            : 0
        }
        data-testid={item.name + '-input'}
      />
    );
  }

  return (
    <FrozenInput
      data-testid={item.name + '-input'}
      value={
        values && !isLoading && item.round
          ? roundOff(
              values[item.key] as string | number,
              Number(round[item.round]),
            )
          : 0
      }
    />
  );
}

function AnalyseDialog({
  values,
  round,
  loading,
  onAnalyse,
  onChangeRound,
  getChains,
  ...props
}: Props) {
  const { t } = useTranslation(['common', 'dialogs']);
  useEffect(() => {
    onAnalyse();
  }, [onAnalyse]);
  const selectOptions = useMemo(
    () =>
      getSelectOptionsFromSchema(
        { enum: range(0, 8), enumNames: DECIMAL_PLACES_ENUM_NAMES },
        t,
      ),
    [t],
  );
  // What is drawn does not change while the dialog is open.
  const [polymerChains] = useState(getChains);

  return (
    <Dialog
      title={t('dialogs:process.analyse.dialogTitle')}
      className={classes.analyse}
      withDivider={true}
      needMargin={true}
      valid={() => true}
      buttons={['OK']}
      buttonsNameMap={{ OK: t('common:button.close') }}
      params={props}
    >
      <ul>
        {analyseItems.map((item) => (
          <li
            key={item.key}
            className={classes.contentWrapper}
            data-testid={item.name + '-wrapper'}
          >
            <div className={classes.inputWrapper}>
              <label>{t(`dialogs:${item.nameKey}`)}:</label>
              {renderInputComponent(item, values, loading, round)}
            </div>
            {item.withSelector && item.round ? (
              <div className={classes.selectWrapper}>
                <span>{t('dialogs:process.analyse.decimalPlaces')}</span>
                <Select
                  options={selectOptions}
                  value={round[item.round]}
                  onChange={(val) => {
                    if (item.round) {
                      onChangeRound(item.round, val);
                    }
                  }}
                  className={classes.select}
                  data-testid={item.name + '-select'}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <PolymerValues
        chains={polymerChains}
        decimalPlaces={Number(round.roundWeight)}
      />
    </Dialog>
  );
}

const mapStateToProps = (state: StoreState) => ({
  values: state.options.analyse.values,
  loading: state.options.analyse.loading,
  getChains: () => {
    const { editor } = state;
    return getPolymerChains(
      editor.struct(),
      editor.selection() ? editor.explicitSelected().atoms : undefined,
    );
  },
  round: {
    roundWeight: state.options.analyse.roundWeight,
    roundMass: state.options.analyse.roundMass,
    roundElAnalysis: state.options.analyse.roundElAnalysis,
  },
});

type AppDispatch = ThunkDispatch<StoreState, unknown, Action<string>>;

const mapDispatchToProps = (dispatch: AppDispatch) => ({
  onAnalyse: () => dispatch(analyse()),
  onChangeRound: (roundName: AnalyseRoundName, val: string) =>
    dispatch(changeRound(roundName, val)),
});

const Analyse = connect(mapStateToProps, mapDispatchToProps)(AnalyseDialog);

export default Analyse;
