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

// Checks run at the start of every alternative build, before any bundling.
//
// 1. The Ketcher packages are built: the alternative builds consume their
//    dist/ output, they never build the packages themselves.
// 2. Single React: this folder is an isolated npm project whose node_modules
//    holds bundler tooling only. React, React DOM and the ketcher-* packages
//    must resolve from the repository root install - for the example sources
//    and for the packages alike. If any of them resolves to a second copy
//    (for example, a stray install inside example/ or a package folder), the
//    editor fails at runtime with "Invalid hook call", so fail the build here
//    instead, with a message that says where the copies are.

import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, relative, resolve, sep } from 'node:path';
import {
  ALTERNATIVE_BUILDS_ROOT,
  EXAMPLE_SRC,
  PACKAGES_ROOT,
  REPO_ROOT,
} from './paths.mjs';

const REQUIRED_PACKAGE_OUTPUTS = [
  'ketcher-core/dist/index.modern.js',
  'ketcher-react/dist/index.js',
  'ketcher-react/dist/index.css',
  'ketcher-macromolecules/dist/index.modern.js',
  'ketcher-standalone/dist/binaryWasm/main.js',
];

// Every place from which application code imports React.
const IMPORTERS = [
  resolve(EXAMPLE_SRC, 'index.tsx'),
  resolve(PACKAGES_ROOT, 'ketcher-react/package.json'),
  resolve(PACKAGES_ROOT, 'ketcher-macromolecules/package.json'),
];

const SINGLETON_PACKAGES = ['react', 'react-dom'];
const KETCHER_PACKAGES = [
  'ketcher-core',
  'ketcher-react',
  'ketcher-macromolecules',
  'ketcher-standalone',
];

const display = (path) => relative(REPO_ROOT, path) || '.';

const resolvePackageRoot = (packageName, importer) =>
  realpathSync(
    dirname(createRequire(importer).resolve(`${packageName}/package.json`)),
  );

export const runPreflightChecks = () => {
  const missing = REQUIRED_PACKAGE_OUTPUTS.filter(
    (file) => !existsSync(resolve(PACKAGES_ROOT, file)),
  );
  if (missing.length > 0) {
    throw new Error(
      `Ketcher package build output is missing:\n  ${missing
        .map((file) => `packages/${file}`)
        .join(
          '\n  ',
        )}\nRun "npm run build:packages" from the repository root first.`,
    );
  }

  const rootNodeModules = realpathSync(resolve(REPO_ROOT, 'node_modules'));

  for (const packageName of SINGLETON_PACKAGES) {
    const locations = new Map(
      IMPORTERS.map((importer) => [
        importer,
        resolvePackageRoot(packageName, importer),
      ]),
    );
    const distinct = new Set(locations.values());
    const [location] = distinct;

    if (distinct.size !== 1 || !location.startsWith(rootNodeModules + sep)) {
      throw new Error(
        `"${packageName}" must resolve to one copy in the root node_modules, found:\n` +
          [...locations]
            .map(
              ([importer, path]) =>
                `  ${display(importer)} -> ${display(path)}`,
            )
            .join('\n'),
      );
    }
  }

  for (const packageName of KETCHER_PACKAGES) {
    const location = resolvePackageRoot(packageName, IMPORTERS[0]);
    const expected = realpathSync(resolve(PACKAGES_ROOT, packageName));
    if (location !== expected) {
      throw new Error(
        `"${packageName}" must resolve to the workspace package ${display(expected)}, ` +
          `found ${display(location)}. Run "npm ci" from the repository root.`,
      );
    }
  }

  // Nothing the application imports may come from this folder's own
  // node_modules (bundler tooling only).
  const ownNodeModules = resolve(ALTERNATIVE_BUILDS_ROOT, 'node_modules') + sep;
  for (const packageName of [...SINGLETON_PACKAGES, ...KETCHER_PACKAGES]) {
    if (
      resolvePackageRoot(packageName, IMPORTERS[0]).startsWith(ownNodeModules)
    ) {
      throw new Error(
        `"${packageName}" resolves from example/alternative-builds/node_modules; ` +
          'it must not be installed there.',
      );
    }
  }
};
