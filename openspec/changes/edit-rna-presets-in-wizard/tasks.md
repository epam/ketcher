## 1. Canvas and library entry points

- [x] 1.1 Recognize the five supported attachment-point graphs and apply the Sequence subset. Verify supported graphs and wrong attachment points with the Core preset recognition tests.
- [x] 1.2 Wire the canvas context actions and library wizard actions. Verify the default preset menu and its Delete protection in the browser.
- [x] 1.3 Load component properties and attachment points with the preset request. Verify the initial wizard state for create, duplicate, and edit requests with the preset wizard unit tests.

## 2. Saving and returning to the editor

- [x] 2.1 Save versions by template identity and enforce the Code and alias rules. Verify new Code, unchanged Code, and inherited aliases with the preset library and save tests.
- [x] 2.2 Apply instance or all-instance replacements through the editor history and restore the editor session. Verify mode restoration, Undo, and failure handling with the wizard session and preset save tests.

## 3. Integration checks

- [x] 3.1 Verify the existing peptide MOL V3000 API and file exports in Chromium and Popup. Reopen the exported structure and compare its chains and connections.
- [x] 3.2 Verify the Sequence preview for imported and typed RNA and the DNA and peptide controls. Check that a distinct component version does not acquire a bundled preset's aliases.
- [x] 3.3 Verify default preset protection, popup monomer highlighting, and the first Escape after IDT editing. Rerun the three affected Playwright tests against the verified Linux screenshots.
- [ ] 3.4 Review the GitHub Actions results for the updated PR commit.

## Memory Bank (at archive)

- `.memory-bank/features/macromolecules.md` receives the user-facing requirements in the delta.
- `.memory-bank/invariants.md` records versioned preset and alias ownership alongside standalone monomer identity.
- `.memory-bank/modules/editor-engine.md` records the preset wizard request and session contract.
- `.memory-bank/modules/monomer-library.md` records identity, component resolution, publication, and journal replay.
- `.memory-bank/modules/operations-history.md` records canvas replacement, Undo, and rollback.
