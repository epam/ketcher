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

import type { ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { KetcherLogger } from 'ketcher-core';
import { ErrorFallback } from './ErrorFallback';

export interface KetcherErrorBoundaryProps {
  children: ReactNode;
  /** Names the boundary in the log entry, e.g. `'molecules-app'`. */
  scope: string;
  /** Called once with the error message after a render error is caught. */
  onError?: (message: string) => void;
  /** Rendered instead of `children` after a crash. Defaults to `ErrorFallback`. */
  fallback?: ReactNode;
}

const toMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * Contains errors thrown while its children render, so they do not unmount
 * the rest of the editor or the host page. Errors from event handlers,
 * promises and timers are not caught; React boundaries cannot see them.
 */
export function KetcherErrorBoundary({
  children,
  scope,
  onError,
  fallback = <ErrorFallback />,
}: KetcherErrorBoundaryProps) {
  const handleError = (error: unknown) => {
    KetcherLogger.error(`KetcherErrorBoundary::${scope}`, error);

    try {
      onError?.(toMessage(error));
    } catch (handlerError) {
      // A failing host handler must not stop the fallback from rendering.
      KetcherLogger.error(
        `KetcherErrorBoundary::${scope}::onError`,
        handlerError,
      );
    }
  };

  return (
    <ErrorBoundary fallback={fallback} onError={handleError}>
      {children}
    </ErrorBoundary>
  );
}
