---
name: review-pr
description: Review a Ketcher pull request with the review lenses its diff needs, and write the verified findings and the review brief.
argument-hint: '<PR number> | REPO: <owner/repo> PR_NUMBER: <N>'
disable-model-invocation: true
allowed-tools: Bash(gh pr diff:*),Bash(node scripts/review-panel.mjs:*),Bash(gh pr view:*),Bash(gh pr comment:*),Bash(gh issue view:*)
---

Arguments: $ARGUMENTS

The arguments name the pull request (`PR_NUMBER`) and may name the repository (`REPO`, `epam/ketcher` when absent). Run every `gh` call as `gh <command> <PR_NUMBER> --repo <REPO>`.

This skill is the local and agent review. In CI the review runs as a workflow in code, the hub in `scripts/review/`, which `claude-review.yml` starts from a review label; this skill posts nothing on its own. Both share the panel script, the lens files and the role prompts, so the two reviews stay close. Every finding follows the [output contract](../../../.memory-bank/review-workflow.md#output-contract).

1. Get the diff with `gh pr diff`.
2. **Panel.** Run `node scripts/review-panel.mjs --pr <PR_NUMBER> --repo <REPO>` and take the lenses it prints, as [Panel](../review-lenses/SKILL.md#panel) in the review-lenses skill says. With `No lens applies.`, go to step 5. Done when you have the panel.
3. **First pass, on the diff alone.** Run one review subagent per lens on the panel, in parallel, each with the [review-lenses skill](../review-lenses/SKILL.md) and its lens file. They can read files but not run `gh`, so pass each the diff text, with read-only file tools. Per-tool dispatch melodies, and what to do in a tool without subagents, are in [ROLES.md](../ketcher-flow/roles/ROLES.md) under the reviewer row. Done when every lens on the panel has reported.
4. **Verify.** Check each finding with the [verifier role](../review-lenses/verifier.md), the one the hub uses: open the cited `file:line`, confirm its failing scenario, and confirm, drop or re-rate the finding. A finding is never verified by the subagent that found it. Done when every finding is confirmed, dropped, or an open question.
5. **The linked issue.** Read the PR description with `gh pr view`, fetch the issue it links with `gh issue view`, and answer whether the diff fixes it, as the [linked-issue role](../review-lenses/linked-issue.md) sets. With no linked issue, the answer is "no linked issue". The answer goes in the brief.
6. **Findings.** Every finding goes in the brief, numbered, in the order the output contract sets, with the open questions after them. Each one is a list item `<n>. <location> · <severity and ID> · <claim>`, with `Failing scenario: …` on its own line under it, indented to the item's text, so a reader sees the short claim first and the reason under it. Write every location as a link whose text is the `path:line` code span and whose destination is `https://github.com/<REPO>/blob/<head sha>/<path>#L<line>`, with the head sha from `gh pr view <PR_NUMBER> --repo <REPO> --json headRefOid`: the brief is one comment, so a plain `path:line` leaves the reader to find the line by hand. Done when each one is in the brief.
7. **The brief.** Write it as [Human review](../../../.memory-bank/review-workflow.md#human-review) sets, even when no finding survives: then it says in words that the lenses ran and found no problem, or why it cannot say that. The brief has no inline comments, so its feedback ask names only the reply `Dismissed <n>: <why>`, as the [feedback loop](../../../.memory-bank/review-workflow.md#feedback-loop-and-rule-life-cycle) says. It is not one of the hub's rounds and no label starts it, so it names no round and no next round. Show it to the user and post it with `gh pr comment` only on their approval: it is public on the PR.
