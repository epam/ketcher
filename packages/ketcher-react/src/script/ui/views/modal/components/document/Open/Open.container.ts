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

import Open, { type OpenProps, type OpenResult } from './Open';

import type { BaseCallProps } from '../../../modal.types';
import { connect } from 'react-redux';
import { KetcherLogger, waitForPaint } from 'ketcher-core';
import { canExecuteClipboardCommand } from '../../../../../component/cliparea/cliparea';
import { load } from '../../../../../state';
import { changeImage } from '../../../../../state/options';
import { setAnalyzingFile } from '../../../../../state/request';

type StateProps = OpenProps;

type DispatchProps = {
  // Null comes from the Dialog's Enter key handler (see onOk below).
  onOk: BaseCallProps<OpenResult | null>['onOk'];
  onImageUpload: (file: File) => void;
};

const mapStateToProps = (state): StateProps => ({
  server: state.server,
  errorHandler: state.editor.errorHandler,
  isRecognizeDisabled: state.actionState.recognize?.disabled,
  isAnalyzingFile: state.requestsStatuses.isAnalyzingFile,
});

export const mapDispatchToProps = (dispatch): DispatchProps => ({
  // `result` is null when the Dialog's Enter key handler calls onOk: the Open
  // dialog has no form result, and its own buttons pass one explicitly.
  onOk: (result: OpenResult | null) => {
    if (!result) return;
    if (result.fragment) canExecuteClipboardCommand('copy');
    // Show the loader and let it paint before `load` starts: KET is parsed and
    // the structure is rendered synchronously on the main thread, which would
    // otherwise freeze the dialog before the loader reaches the screen.
    dispatch(setAnalyzingFile(true));
    void (async () => {
      try {
        await waitForPaint();
        await dispatch(
          load(result.structStr, {
            fragment: result.fragment,
            'input-format': result['input-format'],
          }),
          // TODO: Removed ownProps.onOk call. consider refactoring of load function in release 2.4
          // See PR #731 (https://github.com/epam/ketcher/pull/731)
        );
      } catch (error) {
        // `load` resets the loader itself on parse errors; this covers a
        // rejection from outside its try block, so the dialog is not stuck.
        KetcherLogger.error('Open.container.ts::onOk', error);
        dispatch(setAnalyzingFile(false));
      }
    })();
  },
  onImageUpload: (file) => {
    dispatch(changeImage(file));
  },
});

const OpenContainer = connect(mapStateToProps, mapDispatchToProps)(Open);
export default OpenContainer;
