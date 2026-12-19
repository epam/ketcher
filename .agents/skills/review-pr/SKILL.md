---
name: review-pr
description: Review a Ketcher pull request locally with the review hub, the same review CI runs, show the brief, and post it only on approval.
argument-hint: '<PR number> | REPO: <owner/repo> PR_NUMBER: <N>'
disable-model-invocation: true
allowed-tools: Bash(node scripts/review/index.mjs:*),Bash(gh pr comment:*)
---

Arguments: $ARGUMENTS

The arguments name the pull request (`PR_NUMBER`) and may name the repository (`REPO`, `epam/ketcher` when absent).

This skill runs the review hub in `scripts/review/`, the code that `claude-review.yml` runs in CI, with `--local`. The review itself lives there: panel, passes, verifier, merge, cap and brief are described in [AI review](../../../.memory-bank/review-workflow.md#ai-review). A local review covers the whole pull request whatever CI's rounds reviewed, puts every finding in the brief, adds no round, and writes nothing to GitHub; only step 3 does, on approval.

1. **Run the hub** from the repository root:

   ```
   node scripts/review/index.mjs --pr <PR_NUMBER> --repo <REPO> --local
   ```

   Add `--finder-model claude-opus-5-5 --verifier-model claude-opus-5-5` when the user asks for Opus, as the `Claude Review: Opus` label does in CI. A run takes a few minutes; give the command a 15-minute timeout. Done when it exits: 0 with the brief on stdout and in `review-brief.md`, or 1 with an error (see _Errors_).

2. **Show the brief** to the user as the hub printed it. Do not edit, reorder or add findings: the brief is the hub's output.
3. **Post** only when the user approves: `gh pr comment <PR_NUMBER> --repo <REPO> --body-file review-brief.md`. It is public on the pull request, posted from the user's account, and does not count as a CI round.

## Preconditions

- `CLAUDE_CODE_OAUTH_TOKEN` in the shell that starts Claude Code: the hub's model runs use `claude -p --safe-mode`, which does not read an interactive login. `claude setup-token` creates one.
- A GitHub token: `GITHUB_TOKEN` or `GH_TOKEN`, or else a `gh` login (`gh auth status`).
- The hub's dependencies: `npm install` at the root.

## Errors

| Output                                                                                                                      | Cause and fix                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `Pass without a result: …: run failed (HTTP 401): Not logged in · Please run /login`, then `The local review has no result` | No `CLAUDE_CODE_OAUTH_TOKEN`. Set it and restart Claude Code.                                         |
| `Pass without a result: …: run failed (HTTP 429)` or a usage-limit message                                                  | The account is out of usage. Run again after its reset.                                               |
| `ExecaError: Command failed with exit code 1: gh auth token` and `no oauth token found for github.com`                      | No GitHub token. Run `gh auth login`, or set `GITHUB_TOKEN`.                                          |
| `Pass without a result` lines and a brief                                                                                   | Some passes failed: the brief names each one with its reason. Show it as it is, and say which failed. |

Tell the user the cause and the fix, and do not review the pull request by hand in the hub's place: a hand review is not the review CI runs.
