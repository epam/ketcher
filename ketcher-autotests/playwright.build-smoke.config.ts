/* eslint-disable no-restricted-exports */
/**
 * Browser smoke test for a production build of the example application,
 * whichever bundler produced it: the official Vite build or one of the
 * alternative builds in example/alternative-builds (Rollup, Webpack, SWC,
 * Rspack, Next.js).
 *
 * Kept apart from playwright.config.ts on purpose: its testDir is
 * ./build-smoke, which the main config (testDir ./tests) never reads, and it
 * starts its own static server for the build under test.
 *
 * Usage, from ketcher-autotests/:
 *   BUILD_DIR=example/dist/standalone npx playwright test -c playwright.build-smoke.config.ts
 *   BUILD_DIR=example/alternative-builds/dist/rollup npx playwright test -c playwright.build-smoke.config.ts
 *
 * BUILD_DIR is relative to the repository root (or absolute). SMOKE_PORT
 * defaults to 4010, clear of the example's serve ports (4001/4002) and the
 * Vite dev server (5173).
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { PlaywrightTestConfig, devices } from '@playwright/test';

const repoRoot = path.resolve(__dirname, '..');

function resolveBuildDir(): string {
  const buildDir = process.env.BUILD_DIR;
  if (!buildDir) {
    throw new Error(
      'Set BUILD_DIR to the build to test, relative to the repository root, ' +
        'e.g. BUILD_DIR=example/alternative-builds/dist/rollup',
    );
  }
  const absoluteBuildDir = path.resolve(repoRoot, buildDir);
  // serve reads serve.json (SPA rewrites) from the served directory itself.
  for (const requiredFile of ['index.html', 'serve.json']) {
    if (!existsSync(path.join(absoluteBuildDir, requiredFile))) {
      throw new Error(
        `${requiredFile} not found in ${absoluteBuildDir}: build first.`,
      );
    }
  }
  return absoluteBuildDir;
}

const buildDir = resolveBuildDir();
const port = Number(process.env.SMOKE_PORT ?? 4010);
const origin = `http://127.0.0.1:${port}`;
// `serve` is installed at the repository root (a devDependency of example).
const serveBin = path.join(
  path.dirname(require.resolve('serve/package.json')),
  'build',
  'main.js',
);
const isCI = process.env.CI_ENVIRONMENT === 'true' || Boolean(process.env.CI);

const config: PlaywrightTestConfig = {
  testDir: './build-smoke',
  timeout: 120_000,
  fullyParallel: false,
  forbidOnly: isCI,
  retries: 0,
  workers: 1,
  reporter: [
    ['line'],
    ['html', { outputFolder: 'playwright-report/build-smoke', open: 'never' }],
  ],
  webServer: {
    command: `node "${serveBin}" "${buildDir}" --listen tcp://127.0.0.1:${port} --no-clipboard --no-port-switching`,
    url: origin,
    // Never reuse a server already on the port: it could be serving a
    // different build than BUILD_DIR.
    reuseExistingServer: false,
    timeout: 60_000,
  },
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 720 },
    baseURL: origin,
    actionTimeout: 30_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: {
      headless: true,
      args: ['--disable-gpu', '--no-sandbox'],
    },
  },
  projects: [{ name: 'chromium-build-smoke' }],
};

export default config;
