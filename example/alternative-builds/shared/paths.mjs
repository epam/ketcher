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

// Absolute paths shared by every alternative build. The application itself
// (example/src, example/public, example/serve.json) is never copied or
// duplicated: each bundler reads it from its one location in `example/`.

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALTERNATIVE_BUILDS_ROOT = fileURLToPath(
  new URL('..', import.meta.url),
);
export const EXAMPLE_ROOT = resolve(ALTERNATIVE_BUILDS_ROOT, '..');
export const REPO_ROOT = resolve(EXAMPLE_ROOT, '..');
export const PACKAGES_ROOT = resolve(REPO_ROOT, 'packages');

export const EXAMPLE_SRC = resolve(EXAMPLE_ROOT, 'src');
export const EXAMPLE_PUBLIC = resolve(EXAMPLE_ROOT, 'public');
export const EXAMPLE_TSCONFIG = resolve(EXAMPLE_ROOT, 'tsconfig.json');
export const EXAMPLE_SERVE_CONFIG = resolve(EXAMPLE_ROOT, 'serve.json');

/** Output directory of one alternative build, e.g. `dist/rollup`. */
export const getOutDir = (bundler) =>
  resolve(ALTERNATIVE_BUILDS_ROOT, 'dist', bundler);

/** Chunks and the Indigo worker/.wasm all live in this output folder. */
export const JS_DIR = 'static/js';
export const CSS_DIR = 'static/css';
export const MEDIA_DIR = 'static/media';
