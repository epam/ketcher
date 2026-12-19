import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { prCheckout } from './checkout.mjs';

const PR = { number: 7, baseSha: 'b'.repeat(40), headSha: 'c'.repeat(40) };

/**
 * A fake execa that records every git call. `missing` lists the commits the
 * clone lacks.
 * @param {string[]} [missing]
 */
function fakeExec(missing = []) {
  const calls = [];
  const exec = async (command, args) => {
    calls.push(args.slice(2));
    const [name, , spec] = args.slice(2);
    if (name === 'cat-file') {
      const commit = spec.replace('^{commit}', '');
      return { exitCode: missing.includes(commit) ? 1 : 0 };
    }
    return { exitCode: 0 };
  };
  return { exec, calls };
}

const parent = () => mkdtempSync(join(tmpdir(), 'checkout-test-'));

test('the worktree is a detached checkout of the head, in a new folder', async () => {
  const { exec, calls } = fakeExec();
  const checkout = await prCheckout({
    repoDir: '/repo',
    repo: 'epam/ketcher',
    pr: PR,
    exec,
    parent: parent(),
  });

  assert.match(checkout.dir, /ketcher-review-7-/);
  assert.ok(!calls.some(([name]) => name === 'fetch'));
  assert.deepEqual(calls.at(-1), [
    'worktree',
    'add',
    '--detach',
    '--quiet',
    checkout.dir,
    PR.headSha,
  ]);

  await checkout.remove();
  assert.deepEqual(calls.at(-1), [
    'worktree',
    'remove',
    '--force',
    checkout.dir,
  ]);
});

test('a commit the clone lacks is fetched from the repository', async () => {
  const { exec, calls } = fakeExec([PR.headSha]);
  await prCheckout({
    repoDir: '/repo',
    repo: 'epam/ketcher',
    pr: PR,
    exec,
    parent: parent(),
  });

  const fetches = calls.filter(([name]) => name === 'fetch');
  assert.deepEqual(fetches, [
    [
      'fetch',
      '--quiet',
      '--no-tags',
      'https://github.com/epam/ketcher.git',
      PR.headSha,
    ],
  ]);
});
