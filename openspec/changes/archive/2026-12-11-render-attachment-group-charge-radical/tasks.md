# Tasks

## 1. Domain model and KET persistence

- [x] 1.1 Add `charge` and `radical` to `AttachmentGroup` / attributes / `clone`, defaulting to 0; verify entity unit tests cover construction and clone
- [x] 1.2 Extend `KetAttachmentGroup` and fromKet/toKet so non-zero keys round-trip and zeros are omitted; verify with KET serializer unit tests (including paste/clone paths that rebuild groups)

## 2. Placement helpers

- [x] 2.1 Implement occupied label offset from the first haptic bond on the AG (snap to quadrant, then `along` / `perp`, `AG_LABEL_OFFSET_FACTOR`); verify unit tests for left/right under several bond directions and multi-bond “first found”
- [x] 2.2 Implement unoccupied bond-clearance placement (max clearance quadrant, double-bond inner stroke) and outward-mapped radical/charge offsets; verify unit tests for bent V / Y-flip / rotation cases

## 3. Rendering and marker appearance

- [x] 3.1 Draw AG charge/radical from `ReAttachmentGroup.show` using the helpers, atom radical glyphs, and `fontszsubInPx * AG_CHARGE_FONT_SCALE` (`0.6`) for charge; verify unit/render tests or snapshot coverage for occupied and unoccupied
- [x] 3.2 Unoccupied marker always black, 41×41, paper background at 95% opacity; occupied hover keeps teal accent/fill; verify marker state tests match

## 4. Integration verification

- [x] 4.1 Run `npm run test:types` and affected `ketcher-core` unit tests; fix regressions
- [x] 4.2 Run `verify-ketcher` for occupied and unoccupied AG with charge/radical (and hover appearance); tune offset/font/hover opacity constants if screenshots disagree with mockups; record evidence for the PR

## Memory Bank (at archive)

- `.memory-bank/features/attachment-groups.md` (new; fold this change’s delta)
- `.memory-bank/features/README.md` (link the new feature)
- `.memory-bank/domain.md` (AG charge/radical semantics)
- `.memory-bank/glossary.md` (if AG definition needs charge/radical)
- `.memory-bank/formats/` (KET attachment-group `charge` / `radical` keys — exact file chosen from formats index at archive)
- Likely a render/modules note if an existing AG/haptic module file exists by then; otherwise document under the feature + domain only

## Workflow follow-up

- Archive with `openspec archive render-attachment-group-charge-radical --skip-specs` and fold deltas into the memory-bank files above in the same commit.
