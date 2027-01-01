# Review workflow

> How does a change get from branch to merge, and who checks what?

Items marked **planned** do not exist yet. Each names the phase (and task) of the review-harness plan that builds it, so no reader takes it for a current mechanism. Unmarked items exist in the repo today.

## Flows

Three flows lead to a merge. The PR type decides what the PR must contain, whichever flow produced it (see the PR-type contract below).

### OpenSpec feature flow

For features and high-risk changes. Only those need a spec.

1. **Propose.** Add `openspec/changes/<change>/` with `proposal.md`, spec deltas, `design.md`, and `tasks.md`.
2. **Implement.** Tick each task when it is done, one at a time.
3. **Archive.** Move the change to `openspec/changes/archive/`. Archive with `--skip-specs`, then fold the change's deltas into the owner of current behavior, `.memory-bank/features/<capability>.md`.

Agents run this flow with the `ketcher-flow` skill, which calls the `openspec-*` skills. Using the skills is optional for people. OpenSpec is pinned in the root `devDependencies`; run `npm run setup:skills` after `npm install` to generate the `openspec-*` skills locally. CI runs `openspec validate --all --strict` and `openspec validate --archived` on every PR.

### Ticket flow

For bugs, refactors, and lint cleanups. No spec: one ticket, one PR, linked to the issue. Agents run it with the `ketcher-flow` skill (`.agents/skills/ketcher-flow/`): a bug is diagnosed to a failing test and approved by the user before the fix, a refactor is pinned by tests before code moves, and a small change goes straight to a PR.

### Large-scale change flow

For changes too large to read line by line. Follow the [large-scale change protocol](#large-scale-change-protocol) at the end of this file. The `large-scale-change` label starts it (planned: the label does not exist yet; routing is Phase 4, task 4.6).

## PR-type contract

Checked for every PR, whatever flow the author used. The author ticks nothing: the AI review names the type in the brief, from the diff and the linked issue. A linked issue of type `Bug` makes a bug fix. A new folder in `openspec/changes/` makes a feature, and a move into `openspec/changes/archive/` an archive. A structure change with no behavior change is a refactor when it adds tests that pin the behavior, and a small change when it adds none. A large-scale change also has one of the other types. A PR that matches no row has no contract beyond review.

| PR type                       | Must contain                                                     | Checked by                                                                                                                                                              |
| ----------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bug fix                       | Linked issue, a regression test                                  | AI review brief. Danger warns when the PR changes no unit or E2E test                                                                                                   |
| Feature                       | An OpenSpec change (or a spec in the same format), tests         | `openspec validate --all --strict` in CI. Danger fails the PR without a file in `openspec/changes/`, and warns when it changes no unit or E2E test (backmerges skipped) |
| Refactor                      | Tests that pin today's behavior, committed before the code moves | The human reviewer. The AI review brief does not name this type: no file list shows whether behavior changes                                                            |
| Small change                  | No behavior change; existing tests and the type check hold it    | The human reviewer. The AI review brief does not name this type: no file list shows whether behavior changes                                                            |
| Large-scale change            | The large-scale change protocol sections                         | Danger fails the PR when a section is missing or still holds the template text. Planned: the codemod replay check (Phase 3, task 3.8)                                   |
| Archive of an OpenSpec change | No unchecked tasks                                               | `openspec validate --archived` in CI                                                                                                                                    |

## Review pipeline

The stages run in this order: gates, risk tier, AI review, human review.

### Gates

Today, `.github/workflows/ci.yml` runs on every PR: dependency audit, build, `npm test`, `openspec validate`, the example-ssr build, lint, and test, and `check:autotests` (type check and lint of `ketcher-autotests`). `run-tests.yml` and `run-tests-popup.yml` run the Playwright suite. `sonar.yml` runs the SonarQube quality gate, and `codeql-analysis.yml` runs CodeQL.

`danger.yml` runs Danger on every PR to `master` and `release/**`. The rules are in `scripts/pr-checks.mjs`. A fail blocks the PR; a warning only shows in Danger's comment.

| Rule         | Fails                                                                                                | Warns                                                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Title        | No issue prefix while the PR links an issue. A `Backmerge: ` prefix is allowed                       | An issue in the title that the PR does not link                                                                                             |
| Branch       | Its name contains `#`                                                                                |                                                                                                                                             |
| Linked issue |                                                                                                      | The PR links no issue (`Closes #N`)                                                                                                         |
| Size         |                                                                                                      | Over 400 changed code lines. Documentation, agent skills, fixtures, lockfiles and snapshots are not counted. Skipped on large-scale changes |
| File length  |                                                                                                      | A package source file grows past 1,000 lines (R16). A file already over it is skipped                                                       |
| Unit test    |                                                                                                      | `ketcher-core` domain or operations code changed with no unit test change                                                                   |
| PR type      | The PR-type contract above: Feature without an OpenSpec change; a large-scale change section missing | Bug fix or Feature without a test change                                                                                                    |
| Memory bank  |                                                                                                      | The body has no `Memory bank:` line (`not needed` is a valid answer). Backmerges skipped                                                    |
| Reviewers    |                                                                                                      | No requested reviewer or team. Draft PRs skipped                                                                                            |

Planned:

- `check:agent-docs` in CI. It runs locally today: `npm run check:agent-docs`.
- Codemod replay check and compare scripts, on large-scale change PRs only (Phase 3, tasks 3.8, 3.9).

### Risk tier (planned: Phase 4)

- Each PR gets a `risk:*` label, set from changed paths, changed line count, dependency changes, and public exports (planned: tasks 4.1, 4.2). The highest file tier wins. Over 400 changed lines raises the tier one level.
- A `large-scale-change` PR is at least `high` (planned: task 4.6).
- Code owners per module, so that high-tier PRs need one (planned: task 4.3; decision D3).

### AI review

The `Run Claude Review` label starts `claude-review.yml`, which runs the review hub, `scripts/review/`. The `Claude Review: Opus` label starts it too and runs both roles on the stronger model. The hub is deterministic code, not an agent: it decides every step, and each model run is an isolated, read-only `claude -p` call that answers with a JSON schema. The prompts and the rules come from the base branch, so a PR cannot change its own review.

1. **Panel.** `scripts/review-panel.mjs` picks the review lenses the diff needs from its changed paths and the lines it adds to source code. A diff that no lens applies to gets only the linked-issue check and the brief.
2. **Finders.** One run per lens on the panel reads the diff, without the PR description, with a suspicion stance.
3. **Merge and duplicates.** Findings of the same file and rule close to each other are merged in code. Findings that describe the same defect in different words are merged by one model run, and only when it answers with high confidence.
4. **Verifier.** Each finding is checked against the code before it is posted, and is confirmed, dropped or re-rated. When the verifier asks for it, an extra pass deepens the security or the reuse lens: at most one per lens per round, so at most two. The extra findings go through the same merge and duplicates step, and one that repeats a finding of the round is dropped.
5. **Linked issue.** One run answers whether the diff fixes the issue the PR links. It reads the diff of the whole PR in every round, also in a later round that reviews only the new commits, since a few new commits, or none, do not fix an issue on their own.
6. **Output.** At most ten verified findings, at most ten inline comments, and the review brief as one top-level comment. Every finding follows the [output contract](#output-contract).

Rounds are manual. The hub removes the label when the run ends, except after a round without a result (below), so a new round needs the label again, and that round comments only on what the earlier rounds did not. A later round reviews only the new commits. It reviews the whole pull request again when the branch was force-pushed or the base branch was merged into it, because then the new commits are no longer the pull request's alone. After three rounds the hub posts the round-limit comment and runs no model. The rounds are a budget, not a plan, so the brief says so under its heading: a pull request gets at most three rounds, and the next one runs only when someone adds the `Run Claude Review` label again. The brief of the third round says it was the last.

The hub adds the `Reviewed by agent` label when a round has posted its brief, or the round-limit comment, which follows only an earlier brief. The label stays, so the PR list shows the PRs the agent reviewed at least once and can be filtered by it. A dry run, or a run that fails before its brief is posted, does not add it, and a later round adds it again without error. A maintainer creates the label in the repository.

Both roles run on `claude-sonnet-5-5`, and the `Claude Review: Opus` label runs them on `claude-opus-5-5`. The finder model runs the lens passes; the verifier model runs the verifier, the duplicates and the linked-issue runs. The `REVIEW_FINDER_MODEL` and `REVIEW_VERIFIER_MODEL` repository variables change a role's model without a pull request, and `REVIEW_STRONG_MODEL` changes the model the `Claude Review: Opus` label sets.

A model run can fail, for example when the account has run out of usage. The hub prints the reason of every failed run to the job log, one line per run, without a secret value and without the run's input or answer. A round has no result when its finder passes ran and none answered, when findings went to verification and no verifier answered, or when it made model runs and none answered. A linked-issue answer alone is not a result, since it says nothing about the code. A round without a result posts no brief and no inline comment, so it writes no round marker: it does not count against the three rounds, and the next run repeats it on the same range. It fails the job with the reasons, and the review label stays on the PR, so the PR shows that its review is still due. To run the round again, take the label off and add it again. A round that fails only in part posts its brief, which names each pass without a result and its reason. A round that needs no model run, because no lens applies and no issue is linked, posts its brief as before.

`/review-pr` runs the same hub on a developer's machine, with `--local`. A local review is not a round: it reads no round state and reviews the whole pull request, in a temporary worktree of its head, so the model runs read the pull request's files whatever branch the checkout is on. It writes nothing to GitHub. Its brief has no marker and no round number, and holds every finding, since a person posts it as one comment with `gh pr comment`; a brief posted from a person's account never counts as a round, because the hub reads markers only from its own. The prompts, rules and documents come from the local checkout, not from the base branch. A local run needs `CLAUDE_CODE_OAUTH_TOKEN` in the shell, since the model runs use safe mode, which reads no interactive login, and a GitHub token or a `gh` login. A model run never inherits `CLAUDECODE` or `CLAUDE_CODE_ENTRYPOINT`, so the hub can start from inside a Claude Code session. `--dry-run` is different: it prints what the next CI round would post, rounds and marker included.

Planned:

- Module docs loaded by their `paths:` lists from Phase 1 (task 5.3).
- Suggestion blocks in inline comments, and a second, independent verifier pass (task 5.4).
- AI review may raise a risk tier, never lower it (task 5.5).
- An evaluation set that measures recall and false positives on known PRs, and sets the default models from the result (follow-up of #12246).

### Human review

- The reviewer reads the review brief first, then, for large-scale change PRs, the review map.
- Today, `.github/auto_assign.yml` assigns one reviewer from the `core` group.
- Large-scale change PRs need two reviewers, one of them a code owner (planned: task 4.3; decision D9). A 30-minute walkthrough call replaces the first async review round.
- The brief is one top-level comment. It states whether the diff fixes the linked issue, the PR type, the panel, the count of findings per severity, the findings that did not fit the comment cap, each pass that gave no result with its reason, the feedback ask, and, for large-scale changes, the review map.
- A brief with no finding says so in words, not with a count of zeroes: the lenses ran and found no problem. When it cannot say that, it says why: no lens applies to the diff, or a pass gave no result.

## Output contract

Applies to every AI reviewer, including the review hub, `/review-pr`, and the review lenses. Other documents link here instead of restating it.

1. **Order.** The first pass reads the diff without the PR description. Then fetch the linked issue and answer one question: does the diff fix it? The answer goes in the brief.
2. **Severity.**
   - `blocker`: an invariant break, a regression, or a bug. Fix before merge.
   - `major`: breaks a rule in `.memory-bank/review-rules.md` or a PR-type requirement, with no change in behavior. Fix before merge.
   - `nit`: style or wording. Optional, never blocks.
3. **Content.** Each finding gives `file:line`, the rule or invariant ID, and a failing scenario: the input or sequence that gives the wrong result. The ID is `R<n>` for a rule, `D1`, `A1`, `B1`, and so on for an invariant (see `.memory-bank/invariants.md`), or `none` for a finding no rule covers. The posted text writes it as `Rule R5` or `Invariant D1` and leaves `none` out. Every posted location is a link to that line of the reviewed commit, with the destination `https://github.com/<owner>/<repo>/blob/<head sha>/<path>#L<line>`, so a reader opens the code from the comment instead of searching for the line. A finding leads with a short claim, one sentence of what is wrong; the mechanism and the consequence go in the failing scenario, which the posted text puts on its own line under the claim. A finding without a failing scenario is dropped. For a structural finding, the failing scenario is the concrete change it makes harder, named: "adding a fourth bond type needs edits in these three switches".
4. **Evidence.** A performance or security finding also carries a command and its output (a failing test, a repro script, a measurement) that show the failure. Without one, it is an open question: it goes in the brief or the report, not in an inline comment or a fix.
5. **Comment cap.** At most 10 inline comments per pass, blockers first. Other findings go in the brief, numbered in the order it states them, across its sections. An inline comment has no number: its thread already names it.
6. **Accepted patterns.** Patterns listed in `.memory-bank/accepted-patterns.md` are not raised.
7. **No praise, and no summary** of what the diff does.

## Feedback loop and rule life cycle

Feedback on a finding:

- The review brief asks for it. On an inline comment, a 👎 marks the finding wrong, and a reply in its thread that starts with `Dismissed:` gives the reason in one sentence. A finding of the brief has nothing to react to, so a pull request comment that starts with `Dismissed <n>:`, where `<n>` is the finding's number in the brief, gives the reason. The reason is what moves a rule; the reaction alone can only be counted.
- A reason that says the pattern is fine here makes it a candidate for `.memory-bank/accepted-patterns.md`. A reason that says the rule does not apply to this code narrows the rule's `Scope`.
- Reading the reactions and the `Dismissed` replies back is not automated yet (planned: Phase 5, task 5.6). GitHub keeps both, so a later script still sees the feedback given before it existed.
- A finding that repeats three times becomes a rule proposal (planned: Phase 6, task 6.3).
- Each escaped defect becomes a case in the golden set for the eval (planned: Phase 5, task 5.1; Phase 6, task 6.3).

Rules live in `.memory-bank/review-rules.md` with a `Status` field:

| Status          | Meaning                                                                                   | Moves to                                             |
| --------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `proposed`      | Drafted from review comments or escaped defects. Owners have not approved it.             | `approved`, when the owners approve it (decision D3) |
| `approved`      | The owners accepted the rule.                                                             | `active`                                             |
| `active`        | In the rules file. Generated into `.github/instructions/` unless lint or tsc enforces it. | `moved-to-lint`, or `retired`                        |
| `moved-to-lint` | A lint rule enforces it, and the entry says `Enforced by: lint` (planned: task 3.7).      | `retired`                                            |
| `retired`       | The rule no longer applies. The entry stays, so its ID is not reused.                     | none                                                 |

## Large-scale change protocol

For a change that is too large to read line by line but mostly mechanical. The protocol moves review from reading lines to checking the tool and the evidence. It draws on Google's Large-Scale Changes, codemods, parallel change (expand and contract, strangler fig), stacked PRs, and commit-by-commit review as used for Linux kernel patch series.

**Qualifies (decision D9):** more than 400 changed lines, and either a toolchain or framework upgrade, or at least 80% of changed lines in codemod commits.

**Split options.** Use the first option that works.

1. **Split by package with parallel change.** Old and new tools run side by side, and each PR moves one package. For example, Jest and Vitest coexist: migrate `ketcher-core`, then `ketcher-react`, then `ketcher-macromolecules`, one PR each. Remove the old tool in a last, small PR.
2. **Stack.** When one repo-wide switch cannot be avoided (for example, one root Vite version): a prep PR fixes deprecations on the old version, then the bump PR (mechanical), then follow-up fix PRs.
3. **One PR with separated commits.** Only when options 1 and 2 are impossible.
   - Codemod commits hold the script `scripts/codemods/<name>.mjs` and its output, and nothing else. Trailer: `Codemod: scripts/codemods/<name>.mjs`. The replay check that verifies them is planned (Phase 3, task 3.8).
   - Manual commits hold one reason each, and the message says why.
   - No `Merge master` commits during review. Rebase, then re-run the codemod.

**Required PR body sections** when the `large-scale-change` label is set. Open the PR with `?template=large-scale-change.md` to get them from `.github/PULL_REQUEST_TEMPLATE/large-scale-change.md`.

- **Summary:** a diagram, diff sketch, or tree of the change.
- **Split decision:** which option, and why the earlier options do not work.
- **Codemod:** script path, how to run it, and the known cases it skips.
- **Evidence of equivalence:** output of the compare scripts (planned: Phase 3, task 3.9), before and after the change.
  - Test runner migration: test count per package; tests added, removed, skipped, or renamed; coverage.
  - Build tool upgrade: `dist/` file list and sizes; diff of the public `.d.ts` exports; standalone consumer check passes; E2E passes.
- **Review map:** the 5 to 10 files with decisions, one line each. The author adds self-review comments on those lines.
- **Merge Danger:** the door and the blast radius. Its **Revert plan** says how to roll back, and what else must roll back with it.
- **Closes and Memory bank** lines, as in the standard template.

**Process**

- Risk tier is at least `high` (planned: Phase 4, task 4.6). Category: Ask (Ship/Show/Ask). The author waits for approval before merge.
- Two reviewers, one of them a code owner (decision D9; code owners are planned: Phase 4, task 4.3). A 30-minute walkthrough call replaces the first async review round.
- AI review covers the codemod script and the manual commits only. It skips files that the replay check proves are generated (planned: Phase 5, task 5.7).
- Merge window: agree on a time, ask the authors of conflicting PRs to wait, and merge fast. A long-lived branch collects conflicts.
- A clean-up PR written by an agent that gets merge conflicts is rebuilt: close it and open a new PR from current `master` that reruns the fix. It is not fixed with a conflict-resolution or `Merge master` commit, because that commit is new code no one reviewed. Source: #12784.
