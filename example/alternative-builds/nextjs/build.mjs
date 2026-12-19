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

// Builds the Next.js example: `npm run build:nextjs`. See next.config.mjs.

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { copyStaticFiles } from '../shared/html.mjs';
import { getOutDir } from '../shared/paths.mjs';
import { runPreflightChecks } from '../shared/preflight.mjs';

runPreflightChecks();

const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
const projectDir = fileURLToPath(new URL('.', import.meta.url));
const { status } = spawnSync(process.execPath, [nextBin, 'build', projectDir], {
  stdio: 'inherit',
});
if (status !== 0) {
  process.exit(status ?? 1);
}

// After the build: Next.js owns distDir and clears it at the start of a build.
copyStaticFiles(getOutDir('nextjs'));
