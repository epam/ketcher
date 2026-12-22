import assert from 'node:assert/strict';
import { test } from 'node:test';

// Packages whose source imports react-contexify and clsx (#13132).
const PACKAGES_USING_REACT_CONTEXIFY = [
  'ketcher-react',
  'ketcher-macromolecules',
];

for (const packageName of PACKAGES_USING_REACT_CONTEXIFY) {
  test(`${packageName} bundles react-contexify and clsx and keeps react-contexify's stylesheet external`, async () => {
    const { default: config } = await import(
      `../packages/${packageName}/vite.config.mjs`
    );
    const { external } = config.build.rolldownOptions;

    assert.equal(external('react-contexify'), false);
    assert.equal(external('clsx'), false);
    assert.equal(external('react-contexify/ReactContexify.css'), true);
    // Every other dependency stays external.
    assert.equal(external('lodash'), true);
  });
}
