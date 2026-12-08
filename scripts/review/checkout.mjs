// The pull request checkout of a local review. In CI the workflow checks out
// the head of the pull request next to the base. A local run has only the
// developer's checkout, which may be on any branch, so the model runs would
// read the wrong files. This makes a detached worktree at the head commit,
// for the run to read, and removes it afterwards. The developer's checkout
// and branch stay as they are.

import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execa } from 'execa';

/**
 * A detached worktree of `repoDir` at the head of the pull request. Fetches
 * the base and head commits from GitHub when the clone lacks them, so a pull
 * request from a fork works too.
 * @param {object} options
 * @param {string} options.repoDir the local clone, the base checkout
 * @param {string} options.repo `owner/name`, where the commits are fetched from
 * @param {{ number: number, baseSha: string, headSha: string }} options.pr
 * @param {typeof execa} [options.exec] replaced in tests
 * @param {string} [options.parent] the folder the worktree goes in
 * @returns {Promise<{ dir: string, remove: () => Promise<void> }>}
 */
export async function prCheckout({
  repoDir,
  repo,
  pr,
  exec = execa,
  parent = tmpdir(),
}) {
  const git = (args, options) => exec('git', ['-C', repoDir, ...args], options);
  for (const commit of [pr.baseSha, pr.headSha]) {
    const found = await git(['cat-file', '-e', `${commit}^{commit}`], {
      reject: false,
    });
    if (found.exitCode !== 0) {
      await git([
        'fetch',
        '--quiet',
        '--no-tags',
        `https://github.com/${repo}.git`,
        commit,
      ]);
    }
  }
  const dir = await mkdtemp(join(parent, `ketcher-review-${pr.number}-`));
  await git(['worktree', 'add', '--detach', '--quiet', dir, pr.headSha]);
  return {
    dir,
    remove: async () => {
      await git(['worktree', 'remove', '--force', dir], { reject: false });
    },
  };
}
