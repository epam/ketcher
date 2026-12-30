# Tasks

## 1. Detect information lost by sequence formats

- [x] 1.1 Add the modified-monomer check to the drawing entities manager and cover natural and modified amino acids, RNA bases, sugars (including `dR`), phosphates and a skipped ambiguous monomer; verify with `npm run test:unit -- __tests__/domain/entities/drawingEntitiesManager.test.ts` in `packages/ketcher-core`.
- [x] 1.2 Add the side-chain connection check and cover a linear chain, a side-chain connection, a hydrogen bond between chains and a cyclic chain; verify with the same unit test run.

## 2. Notify during export

- [x] 2.1 Show the two localized, non-blocking notices in the macromolecules Save dialog for FASTA, Sequence (1-letter code) and Sequence (3-letter code) only, and continue the conversion; verify with the type check of `ketcher-macromolecules` and the Save dialog unit tests (the Save dialog snapshot's Emotion class hash moves with the source).
- [x] 2.2 Add the English, Spanish and Simplified Chinese strings; verify the locale JSON files parse and contain both keys.

## 3. Validate integration

- [x] 3.1 Update the FASTA export E2E test for a chain with a side-chain connection to check the notice text, and remove its bug tag.
- [x] 3.2 Run the type check, oxlint and oxfmt on the changed files.
- [x] 3.3 Run `verify-ketcher` and put the result in the PR under "Verified in the app".

## Memory Bank (at archive)

- `.memory-bank/features/import-export.md` — fold the "Sequence format export notices" requirement in. Also reword the guarantee "lossy conversions are surfaced as warnings" and the _Save As_ interaction line, which mention only the molecules-mode _Warnings_ tab.
- No other owner file is expected to change: the checks are new methods on an existing domain entity, with no new module, term, invariant or format. Reconfirm against the diff at archive time: `.memory-bank/modules/` (the macromolecules module, if it lists the Save dialog's checks), `domain.md` and `glossary.md`.
