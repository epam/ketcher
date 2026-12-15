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

interface KetcherErrorBoundaryProps {
  children: ReactNode;
  /** Names the boundary in the log entry, e.g. `'molecules-app'`. */
  scope: string;
  /**
   * The host's handler: called once with the error message after a render
   * error is caught. If it throws, the throw is logged and ignored.
   */
  onError?: (message: string) => void;
  /**
   * Ketcher's own recovery step, such as closing the crashed dialog. It runs
   * after `onError`, also when `onError` throws.
   */
  onCaught?: () => void;
  /** Rendered instead of `children` after a crash. Defaults to `ErrorFallback`. */
  fallback?: ReactNode;
  /**
   * When any value changes after a crash, the boundary clears the error and
   * renders `children` again. Unlike a `key`, it does not remount healthy
   * children.
   */
  resetKeys?: unknown[];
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
  onCaught,
  fallback = <ErrorFallback />,
  resetKeys,
}: Readonly<KetcherErrorBoundaryProps>) {
  // A failing callback must not stop the fallback from rendering, nor stop
  // the next callback from running.
  const runGuarded = (name: string, callback: () => void) => {
    try {
      callback();
    } catch (callbackError) {
      KetcherLogger.error(
        `KetcherErrorBoundary::${scope}::${name}`,
        callbackError,
      );
    }
  };

  const handleError = (error: unknown) => {
    KetcherLogger.error(`KetcherErrorBoundary::${scope}`, error);
    runGuarded('onError', () => onError?.(toMessage(error)));
    runGuarded('onCaught', () => onCaught?.());
  };

  return (
    <ErrorBoundary
      fallback={fallback}
      onError={handleError}
      resetKeys={resetKeys}
    >
      {children}
    </ErrorBoundary>
  );
}
