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

import { useContext, useEffect, useRef } from 'react';

import type { BaseCallProps, ModalContainerProps } from './modal.types';
import classes from './Modal.module.less';
import selectClasses from '../../component/form/Select/Select.module.less';
import clsx from 'clsx';
import mediaSizes from './mediaSizes';
import modals from '../../dialog';
import useResizeObserver from 'use-resize-observer/polyfilled';
import { ketcherProvider } from 'ketcher-core';
import type Editor from '../../../editor';
import type { ModalState } from '../../state/modal';
import { ErrorsContext } from '../../../../contexts';
import { KetcherErrorBoundary } from '../../../../components/ErrorBoundary';

interface ModalProps extends BaseCallProps {
  modal: Pick<ModalState, 'name' | 'form' | 'prop'>;
}

type Props = ModalProps & BaseCallProps & ModalContainerProps;

type ModalContentProps = Omit<Props, 'modal'> & {
  modal: NonNullable<Props['modal']>;
};

/**
 * Dialogs that must not dim or center over the application. The overlay element is
 * still rendered so it keeps swallowing pointer input to the canvas and the toolbars.
 */
const NON_MODAL_DIALOGS = new Set(['settings']);

/**
 * Dialogs that get drag-to-move and resize-from-border behaviour. The overlay marks
 * itself with data-draggable="true" so Dialog detects it via parentElement lookup.
 */
const DRAGGABLE_DIALOGS = new Set([
  'open',
  'analyse',
  'recognize',
  'period-table',
  'extended-table',
  'rgroup',
  'attach',
  'templates',
  'about',
  'miew',
  'atomProps',
  'attachmentPoints',
  'automap',
  'bondProps',
  'check',
  'enhancedStereo',
  'labelEdit',
  'rgroupLogic',
  'save',
  'sgroup',
  'text',
  'info-modal',
]);

// No dialog rendered through this file is resizable — only the Settings panel
// (which uses SettingsPanel.tsx directly) keeps resize handles.

function ModalContent({ modal, ketcherId, ...rest }: ModalContentProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { height, width } = useResizeObserver<HTMLDivElement>({
    ref: containerRef as React.RefObject<HTMLDivElement>,
  });

  const Component = modals[modal.name];

  useEffect(() => {
    const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;

    return () => {
      setTimeout(() => editor.focusCliparea(), 0);
    };
  }, [ketcherId]);

  if (!Component)
    throw new Error(`There is no modal window named ${modal.name}`);

  return (
    <div
      className={clsx(classes.modalOverlay, selectClasses.selectContainer, {
        [classes.nonModal]: NON_MODAL_DIALOGS.has(modal.name),
        [classes.draggableModal]: DRAGGABLE_DIALOGS.has(modal.name),
      })}
      ref={containerRef}
      data-testid={`${modal.name}-dialog`}
      data-draggable={DRAGGABLE_DIALOGS.has(modal.name) ? 'true' : undefined}
    >
      <Component
        className={clsx({
          [classes.smallScreen]:
            (height && height <= mediaSizes.smallHeight) ||
            (width && width <= mediaSizes.smallWidth),
        })}
        ketcherId={ketcherId}
        {...rest}
      />
    </div>
  );
}

function Modal(props: Props) {
  const { modal, ...rest } = props;
  const { errorHandler } = useContext(ErrorsContext);

  if (!modal) return null;

  // A dialog that throws while rendering is closed (onCaught runs onCancel
  // after the host is told); the canvas lives outside this subtree and keeps
  // the structure.
  //
  // resetKeys, not a key: a key would remount ModalContent on every nested
  // dialog switch (atom props -> periodic table -> atom props), and its
  // unmount cleanup would move focus to the canvas behind the new dialog.
  // Closing a crashed nested dialog restores its parent under another name,
  // and the changed name clears the caught error.
  return (
    <KetcherErrorBoundary
      resetKeys={[modal.name]}
      scope={`dialog:${modal.name}`}
      fallback={null}
      onError={errorHandler}
      onCaught={rest.onCancel}
    >
      <ModalContent modal={modal} {...rest} />
    </KetcherErrorBoundary>
  );
}

export type { ModalProps };
export { Modal };
