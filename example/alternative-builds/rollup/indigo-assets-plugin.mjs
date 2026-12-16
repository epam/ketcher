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

// Emits the Indigo worker and .wasm that `ketcher-standalone/dist/binaryWasm`
// loads at runtime. Webpack and Vite do this on their own; Rollup does not.
//
// The package's main.js starts the worker with
//   new Worker(new URL('./assets/indigoWorker.js', import.meta.url), ...)
// and the self-contained worker loads Indigo with
//   new URL('./indigo-ketcher-<version>.wasm', import.meta.url)
// Rollup leaves both expressions unchanged, so each URL resolves relative to
// the file it ends up in. This plugin therefore copies both files, under the
// same relative paths, next to the chunk that contains main.js - which, like
// every chunk of this build, is written to JS_DIR.
//
// No file name or Indigo version is written here: both relative paths are
// read from the package's own files on every build. Anything unexpected - no
// reference, several references, the module in another folder - fails the
// build instead of producing an editor whose Indigo requests 404.
//
// @web/rollup-plugin-import-meta-assets is not used: it copies the worker as an
// opaque asset under a hashed name, but leaves the worker's own .wasm
// reference unhandled, so the .wasm would never be emitted.

import { readFileSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';

const BINARY_WASM_ENTRY = 'ketcher-standalone/dist/binaryWasm';
const RELATIVE_URL_RE =
  /new URL\(\s*(['"])(\.\/[^'"]+)\1\s*,\s*import\.meta\.url\s*\)/g;

const findRelativeUrls = (code, extension) =>
  [...code.matchAll(RELATIVE_URL_RE)]
    .map((match) => match[2])
    .filter((url) => url.endsWith(extension));

export const indigoAssetsPlugin = ({ importer, chunkDir }) => {
  let mainModuleId;
  let workerUrl;

  return {
    name: 'ketcher-indigo-assets',

    async buildStart() {
      const resolved = await this.resolve(BINARY_WASM_ENTRY, importer, {
        skipSelf: true,
      });
      if (!resolved || resolved.external) {
        this.error(`Cannot resolve ${BINARY_WASM_ENTRY} from ${importer}.`);
      }
      mainModuleId = resolved.id;

      const workerUrls = findRelativeUrls(
        readFileSync(mainModuleId, 'utf8'),
        '.js',
      );
      if (workerUrls.length !== 1) {
        this.error(
          `Expected exactly one new URL('./<worker>.js', import.meta.url) in ` +
            `${mainModuleId}, found [${workerUrls.join(', ')}].`,
        );
      }
      [workerUrl] = workerUrls;

      const workerFile = resolve(dirname(mainModuleId), workerUrl);
      const workerSource = readFileSync(workerFile);
      const wasmUrls = findRelativeUrls(workerSource.toString('utf8'), '.wasm');
      if (wasmUrls.length !== 1) {
        this.error(
          `Expected exactly one new URL('./<name>.wasm', import.meta.url) in ` +
            `${workerFile}, found [${wasmUrls.join(', ')}].`,
        );
      }
      const wasmFile = resolve(dirname(workerFile), wasmUrls[0]);

      const workerFileName = posix.join(chunkDir, workerUrl);
      this.emitFile({
        type: 'asset',
        fileName: workerFileName,
        source: workerSource,
      });
      this.emitFile({
        type: 'asset',
        fileName: posix.join(posix.dirname(workerFileName), wasmUrls[0]),
        source: readFileSync(wasmFile),
      });
      this.addWatchFile(workerFile);
      this.addWatchFile(wasmFile);
    },

    generateBundle(_options, bundle) {
      const chunk = Object.values(bundle).find(
        (output) =>
          output.type === 'chunk' && output.moduleIds.includes(mainModuleId),
      );
      if (!chunk) {
        this.error(`${mainModuleId} is not part of any output chunk.`);
      }
      if (posix.dirname(chunk.fileName) !== chunkDir) {
        this.error(
          `${chunk.fileName} contains ${BINARY_WASM_ENTRY} but is not in ` +
            `${chunkDir}/, so its worker URL would not resolve to the copied worker.`,
        );
      }
      if (!chunk.code.includes(workerUrl)) {
        this.error(
          `${chunk.fileName} no longer references ${workerUrl}; the worker URL was rewritten.`,
        );
      }
    },
  };
};
