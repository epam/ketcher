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
  getStructure,
  KetcherLogger,
  ketcherProvider,
  SupportedFormat,
} from 'ketcher-core';
import type { GetHiddenState, UiAction } from './action.types';
import type Editor from '../../editor/Editor';
import isHidden from './isHidden';

type DebugActions = {
  'force-update': UiAction;
  'qs-serialize': UiAction;
  hidden: GetHiddenState;
};

const debugObj: DebugActions = {
  // original: for dev purposes
  'force-update': {
    shortcut: 'Ctrl+Shift+r',
    action: (editor: Editor) => {
      editor.update(true);
    },
    hidden: (options) => isHidden(options, 'force-update'),
  },
  'qs-serialize': {
    shortcut: 'Alt+Shift+r',
    action: (editor: Editor) => {
      getStructure(
        editor.ketcherId,
        ketcherProvider.getKetcher(editor.ketcherId).formatterFactory,
        editor.struct(),
        SupportedFormat.mol,
      )
        .then((molStr) => {
          const molQs =
            'mol=' + encodeURIComponent(molStr).replace(/%20/g, '+');
          const qs = document.location.search;
          if (!qs) {
            document.location.search = '?' + molQs;
          } else if (qs.search('mol=') === -1) {
            document.location.search = qs + '&' + molQs;
          } else {
            document.location.search = qs.replace(/mol=[^&$]*/, molQs);
          }
        })
        .catch((error) => {
          KetcherLogger.error('debug.ts::qs-serialize', error);
        });
    },
  },
  hidden: (options) => isHidden(options, 'qs-serialize'),
};

export default debugObj;
