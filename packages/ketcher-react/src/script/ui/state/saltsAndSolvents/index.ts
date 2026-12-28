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

import type { AnyAction } from 'redux';
import { appUpdate } from '../options/actions';
import {
  type SdfItem,
  SaltsAndSolventsProvider,
  FunctionalGroupsProvider,
} from 'ketcher-core';
import saltsAndSolventsLibrary from '../../../../templates/salts-and-solvents.ket.json';
import { deserializeKetLibrary } from '../../../../templates/ketLibrary';
import { MODES } from 'src/constants';

export interface SaltsAndSolventsState {
  lib: [];
  mode: string;
}

const initialState: SaltsAndSolventsState = {
  lib: [],
  mode: MODES.FG,
};

const saltsAndSolventsReducer = (state = initialState, action: AnyAction) => {
  const { type, payload } = action;
  return type === 'SALTS_AND_SOLVENTS_INIT' ? { ...state, ...payload } : state;
};

export const initSaltsAndSolvents = (lib: SdfItem[]) => ({
  type: 'SALTS_AND_SOLVENTS_INIT',
  payload: { lib },
});

export function initSaltsAndSolventsTemplates() {
  return async (dispatch) => {
    const saltsAndSolventsProvider = SaltsAndSolventsProvider.getInstance();
    const functionalGroupsProvider = FunctionalGroupsProvider.getInstance();
    const templates = deserializeKetLibrary(saltsAndSolventsLibrary);
    const saltsAndSolvents = templates.map(({ struct, props }) => {
      struct.abbreviation = String(props.abbreviation);
      return struct;
    });
    saltsAndSolventsProvider.setSaltsAndSolventsList(saltsAndSolvents);
    functionalGroupsProvider.addToFunctionalGroupsList(saltsAndSolvents);
    dispatch(initSaltsAndSolvents(templates));
    dispatch(appUpdate({ saltsAndSolvents: true }));
  };
}

export default saltsAndSolventsReducer;
