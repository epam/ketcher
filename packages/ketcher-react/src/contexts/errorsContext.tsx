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

import React from 'react';

export interface IErrorsContext {
  errorHandler: (message: string) => void;
}

type ErrorHandler = IErrorsContext['errorHandler'];

const isErrorHandler = (value: unknown): value is ErrorHandler =>
  typeof value === 'function';

/**
 * The host's errorHandler, or undefined when the host passed something that
 * is not a function. Every place that calls the host's handler goes through
 * this, so they all accept and reject the same values.
 */
export const toErrorHandler = (value: unknown): ErrorHandler | undefined =>
  isErrorHandler(value) ? value : undefined;

const errorsContext = React.createContext<IErrorsContext>({} as IErrorsContext);

export default errorsContext;
