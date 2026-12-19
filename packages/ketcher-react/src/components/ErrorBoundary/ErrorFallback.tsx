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

import { useTranslation } from 'react-i18next';
import classes from './ErrorFallback.module.less';

interface ErrorFallbackProps {
  /**
   * Which area crashed. After a macromolecules crash the molecules editor
   * still works, so that text sends the user there instead of to a reload.
   */
  area?: 'editor' | 'macromolecules';
}

/**
 * Shown in place of an editor area after a render error. It depends on
 * nothing but i18next and plain CSS, because the Redux store or the MUI theme
 * may be what failed.
 */
export function ErrorFallback({
  area = 'editor',
}: Readonly<ErrorFallbackProps>) {
  const { t } = useTranslation('components');
  const keys =
    area === 'macromolecules'
      ? {
          title: 'errorBoundary.macromoleculesTitle',
          message: 'errorBoundary.macromoleculesMessage',
        }
      : { title: 'errorBoundary.title', message: 'errorBoundary.message' };

  return (
    <div
      className={classes.errorFallback}
      role="alert"
      data-testid="ketcher-error-fallback"
    >
      <p className={classes.title}>{t(keys.title)}</p>
      <p className={classes.message}>{t(keys.message)}</p>
    </div>
  );
}
