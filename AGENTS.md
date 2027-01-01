# AGENTS.md

Rules for AI coding tools in this repository: Claude Code, Codex, and GitHub Copilot. Tool files (`CLAUDE.md`, `.github/copilot-instructions.md`) point here and add only what one tool needs.

## What Ketcher is

Ketcher is an open-source chemical structure editor written in TypeScript and React. It draws molecules, reactions, macromolecules, and monomers with a custom MVC architecture over SVG.

The repo is an npm workspaces monorepo. The packages are `packages/ketcher-core` (domain and application logic, no React), `packages/ketcher-react` (UI), `packages/ketcher-macromolecules`, and `packages/ketcher-standalone`. `example/` and `demo/` are apps that use them. `ketcher-autotests/` holds the Playwright E2E suite.

## Commands

Run from the repo root unless a line says otherwise. Node.js 24.20.0 or newer and npm 7 or newer are required. [DEVNOTES.md](DEVNOTES.md) has setup details.

- Install: `npm install`. Run it only from the root.
- Set up local agent skills (community and OpenSpec): `npm run setup:skills`. Run after `npm install`.
- Build the packages and the example app: `npm run build`.
- Dev server for the example app: `cd example && npm run dev:standalone`. It serves only `index.html`. The host pages for two editors on one page, Show/Hide, and a popup need a production build: [example-app.md](.memory-bank/modules/example-app.md) says which page a change needs.
- Checks for the four packages: `npm test`. It runs each package's `test` script.
- Unit tests in one package: `cd packages/<name> && npm run test:unit`. Unit tests use Vitest.
- Types in all workspaces: `npm run test:types`.
- Build output checks, after `npm run build`: `npm run check:package-metadata` and `node scripts/check-standalone-consumer.mjs`. Run them before a PR that touches a `vite.config.mjs`, `build-config/`, a package's `exports`, or a build script. [build.md](.memory-bank/build.md#verification) lists all four.
- E2E tests: `cd ketcher-autotests && npm test`. Playwright. Conventions are in `.memory-bank/testing/testing.md`.

## Where knowledge lives

`.memory-bank/` is the knowledge base. Read it before any non-trivial task: before implementing, fixing, refactoring, writing tests, or designing a change, and whenever architecture, domain terms, or invariants are unclear. Each fact has one owner file. Other files link to it and do not restate it.

| Fact                                           | Owner                                            | Format                                                                                                              |
| ---------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Current product behavior (WHEN/THEN scenarios) | `.memory-bank/features/<name>.md`                | Requirements with SHALL text and scenarios, Limitations, Related. Archiving a change folds its deltas here by hand (see the archiving rule below — other owner files below are folded in the same way, not just this one). |
| Architecture and data flow                     | `.memory-bank/architecture.md`                   | Package structure, subsystems, data flow                                                                            |
| Builds and toolchain                           | `.memory-bank/build.md`                          | Targets, build order, per-package pipelines, output contract, verification checks                                   |
| Subsystem                                      | `.memory-bank/modules/<name>.md`                 | Responsibility, Public interfaces, Dependencies, Dependents, Assumptions & constraints                              |
| Domain concepts                                | `.memory-bank/domain.md`                         | Entities, relationships, constraints                                                                                |
| Terms                                          | `.memory-bank/glossary.md`                       | Term, Definition, Used In                                                                                           |
| Non-negotiable rules                           | `.memory-bank/invariants.md`                     | Labeled IDs (D1, A1, B1, ...), each a rule that must never break                                                    |
| Architecture decisions                         | `.memory-bank/adr/YYYY-MM-DD-<title>.md`         | Decision, Context, Alternatives considered, Rationale, Consequences                                                 |
| File formats (KET, MOL)                        | `.memory-bank/formats/`                          | Format specifications and their index                                                                               |
| E2E testing strategy                           | `.memory-bank/testing/testing.md`                | Levels, locations, how to run, selector and fixture rules                                                           |
| Plan for a new E2E spec file                   | `.memory-bank/testing/e2e-test-plan-template.md` | Plan structure, approved before spec code                                                                           |
| Review rules                                   | `.memory-bank/review-rules.md`                   | `### R<n>` blocks with Scope, Severity, Enforced by, Status, Why, Source                                            |
| Accepted review patterns                       | `.memory-bank/accepted-patterns.md`              | `###` per pattern: Where, Why it is accepted, Example                                                               |
| Coding standards                               | `.memory-bank/coding-standards.md`               | Conventions, each with its evidence                                                                                 |
| PR types and review output                     | `.memory-bank/review-workflow.md`                | Flows, PR-type table, output contract                                                                               |
| Public API reference                           | `packages/ketcher-core/docs/`                    | Generated TypeDoc output. It is committed and not regenerated, so check the source before you trust it              |
| Setup and development                          | `DEVNOTES.md`                                    | Human-facing setup guide                                                                                            |
| Agent rules                                    | `AGENTS.md`                                      | Tool files link here                                                                                                |

Rules for updating the memory bank:

- The PR that changes a fact also updates the file that owns it (table above). An OpenSpec change in progress is the exception: it updates the memory bank when it is archived, not before.
- Archiving updates every owner file the change made true or obsolete, not only `.memory-bank/features/`. A behavior change usually also touches a `modules/<name>.md` (responsibility, interfaces, dependencies), and sometimes `domain.md`, `glossary.md`, `invariants.md`, or `formats/`. Decide which from the diff and the feature delta, not from whether the change's `tasks.md` happens to list them.
- The PR description names every memory-bank file it updated (features and any others), or says "Memory bank: not needed".
- Features and `domain.md` name no functions, files, or variables. Put those in `modules/` or code comments.
- Edit each file in the format its row above gives.

## Rules

Each rule lives in one owner file. Read the owner before you change code in its area.

- **Invariants**: [invariants.md](.memory-bank/invariants.md). Rules that must never break. Findings cite their IDs.
- **Review rules**: [review-rules.md](.memory-bank/review-rules.md). Rules a reviewer checks in a diff, with scope, severity, and status.
- **Accepted patterns**: [accepted-patterns.md](.memory-bank/accepted-patterns.md). Patterns that reviewers do not raise.
- **Coding standards**: [coding-standards.md](.memory-bank/coding-standards.md). Language, React, test, and tooling conventions.
- **E2E tests**: [testing.md](.memory-bank/testing/testing.md). Selectors, fixtures, and the E2E planning steps.
- **Review output**: [review-workflow.md](.memory-bank/review-workflow.md#output-contract). Severity levels and the format of each finding.

## Git and commits

- **Never commit/push autonomously.** If a commit/push seems warranted, ask the user first and commit only after explicit approval. Staging (`git add`) is fine without asking.
- **A `ketcher-flow` run** commits in the worktrees it works in, since those commits stay on this machine. It asks before every push and before it opens a PR: _Landing_ in its [SKILL.md](.agents/skills/ketcher-flow/SKILL.md) is that stop.
- Commit subjects and PR titles use the form in [coding-standards.md](.memory-bank/coding-standards.md#tooling-and-process).

## Skills and tool files

- **Shared custom skills** live in `.agents/skills/<name>/`. `.claude/skills/<name>` is a relative symlink to that folder (`../../.agents/skills/<name>`), so Claude Code and Codex read one copy. To share a custom skill, move it there and add the symlink.
- **Claude-only skills** would live directly in `.claude/skills/`. There are none today.
- **Community skills**: `diagnosing-bugs`, `tdd`, and `codebase-design` come from `mattpocock/skills` and are recorded in `skills-lock.json`. After `npm install`, run `npm run setup:skills` from the repo root to restore them locally for Claude Code and agents that use shared `.agents/skills/` (pass `-- --skills-agent <agent>` for another agent). Do not commit the installed skills; put Ketcher specifics in the skill that calls them (`ketcher-flow`).
- **Verification skills**: `create-verification-skill` and `maintain-verification-skill` are adapted from pstack and belong to the repo. They generate and maintain `verify-ketcher`.
- **Verify in the app**: before you report a change that a user can see in the editor as done, run `verify-ketcher`. It starts the example app, drives it in a browser, and saves the exported structure, a screenshot, and console errors as evidence. Put its result in the PR under "Verified in the app". Remote mode is not proven yet.
- **OpenSpec skills**: `openspec-propose` starts a change in `openspec/changes/`, `openspec-apply-change` implements its tasks, and `openspec-archive-change` archives it (then update the memory bank, see above). `openspec-explore`, `openspec-sync-specs`, and `openspec-update-change` help along the way. `npm run setup:skills` generates them locally with the pinned `@fission-ai/openspec` and links them for Claude Code (pass `-- --openspec-tools <tools>` for other tools). Do not commit generated skills or `.agents/skills/.openspec-target`. Ketcher rules for them live in `openspec/config.yaml` under `context:`. Using them is optional; the change folder format is what counts.
- **PR body**: write the title and body of every PR with `write-pr-description` ([SKILL.md](.agents/skills/write-pr-description/SKILL.md)), the Ketcher adaptation of `pr` from `mattpocock/skills`.
- **PR review**: one implementation, the review hub in `scripts/review/`: deterministic code, with one isolated model run per lens and per role ([review-workflow.md](.memory-bank/review-workflow.md#ai-review)). In CI the `Run Claude Review` label (or `Claude Review: Opus`, for the stronger model) starts `claude-review.yml`, which runs it and posts the round. `/review-pr <PR number>` ([SKILL.md](.agents/skills/review-pr/SKILL.md)) runs it locally with `--local`, shows the brief, and posts it only on approval; it needs `CLAUDE_CODE_OAUTH_TOKEN` in the shell. The lens and role prompts both read live in the `review-lenses` skill.
- **Workflow**: `/ketcher-flow <scope>` ([SKILL.md](.agents/skills/ketcher-flow/SKILL.md)) takes a feature, a bug, a refactor, a small change, a list of symptoms, a batch of tasks of any kinds, or review comments on open PRs to a reviewed PR. Features go through the OpenSpec skills. When you take on a task with code changes and your tool cannot run the skill, read that file and follow the flow it picks.
- **E2E tests**: before you write Playwright specs, read [testing.md](.memory-bank/testing/testing.md) and ask the user to proceed. For a new spec file or folder, follow its E2E Test Plans section.
- **Copilot** reads skills from `.agents/skills/` and `.claude/skills/`. `.github/instructions/*.instructions.md` are generated from `review-rules.md`; do not edit them by hand.
- **Subagents**: the repo defines no named agent files. A subagent's instructions live in a skill under `.agents/skills/`, dispatched as [ROLES.md](.agents/skills/ketcher-flow/roles/ROLES.md) says: the prompt names the skill and, where one exists, the lens or role file. Codex and Copilot get the same paths — no generated agent files to maintain.

## Unverified tool behaviors

These are not tested yet. Check each one before you rely on the symlink setup.

- Codex and GitHub Copilot accept SKILL.md frontmatter fields outside the Agent Skills spec, such as `disable-model-invocation`, `argument-hint`, and `user-invocable`.
- GitHub Copilot lists a skill twice when it exists in `.agents/skills/` and is also reached through a `.claude/skills/` symlink.
- Codex and GitHub Copilot CLI let a subagent dispatch subagents, which a `ketcher-flow` batch needs for its task orchestrators. Claude Code allows it by default.
- GitHub Copilot CLI runs the `ketcher-flow` roles as `general-purpose` subagents through its `task` tool, with the model set on each call. GitHub's CLI docs describe this; no run in this repo has tried it.
