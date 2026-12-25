/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

// Build-time values for the `process.env.*` expressions in example/src. The
// packages' dist/ output contains none of its own; third-party dependencies
// (React and others) read only `process.env.NODE_ENV`.
//
// The values match what the official Vite production build actually defines
// (resolved from example/vite.config.js): MODE defaults to 'standalone',
// PUBLIC_URL and REACT_APP_API_PATH default to '', API_PATH falls back to
// REACT_APP_API_PATH. Only the shell environment is read, as with Vite.

export const MODE = process.env.MODE || 'standalone';
export const PUBLIC_URL = process.env.PUBLIC_URL || '';

/** URL prefix of every emitted file, with a trailing slash. */
export const PUBLIC_PATH = PUBLIC_URL
  ? `${PUBLIC_URL.replace(/\/$/, '')}/`
  : '/';

const ENV_VALUES = {
  NODE_ENV: 'production',
  MODE,
  PUBLIC_URL,
  REACT_APP_API_PATH: process.env.REACT_APP_API_PATH || '',
  API_PATH: process.env.API_PATH || process.env.REACT_APP_API_PATH,
  KETCHER_ENABLE_REDUX_LOGGER: 'false',
};

/**
 * `{ 'process.env.MODE': '"standalone"', ... }` - code replacements in the
 * format both DefinePlugin and @rollup/plugin-replace expect.
 */
export const PROCESS_ENV_DEFINES = Object.fromEntries(
  Object.entries(ENV_VALUES).map(([key, value]) => [
    `process.env.${key}`,
    value === undefined ? 'undefined' : JSON.stringify(value),
  ]),
);
