# Proposal

## Why

Indigo already stores charge and radical on an attachment group (AG) as properties of the π system ([Indigo #3923](https://github.com/epam/Indigo/issues/3923), [PR #3966](https://github.com/epam/Indigo/pull/3966)), and writes them in KET. Ketcher can load those files but drops the keys, and never draws them. Before electron delocalisation work, Ketcher needs to keep and render AG charge/radical so loaded structures match what Indigo and chemists expect ([Ketcher #12534](https://github.com/epam/ketcher/issues/12534)).

## What Changes

- Persist optional `charge` and `radical` on the attachment-group domain entity and in KET read/write (same encoding as atoms: radical 0–3; omit keys when 0).
- Render charge and radical for occupied AGs (relative to the haptic bond, snapped to a screen quadrant) and unoccupied AGs (quadrant with max clearance from member bonds, counting double-bond inner strokes).
- Update unoccupied AG marker: always black (not gray/teal), 41×41 view box, 95% paper background opacity; occupied hover keeps teal accent.
- **Out of scope:** UI to edit AG charge/radical; MOL/CDX handling in Ketcher (Indigo owns those); changing atom charge/radical tools.

## Capabilities

### New Capabilities

- `attachment-groups`: Attachment-group charge/radical persistence in KET, occupied and unoccupied label placement, and AG center-marker default/hover appearance.

### Modified Capabilities

- (none — no existing feature file yet owns attachment-group rendering; this capability becomes `.memory-bank/features/attachment-groups.md` at archive.)

## Impact

- **`ketcher-core`** — `AttachmentGroup` attributes; KET `KetAttachmentGroup` + fromKet/toKet; `ReAttachmentGroup` / `attachmentGroupRender` for labels and marker colors; helpers for bond-clearance quadrant selection and bond-relative offsets.
- **Formats** — KET attachment-group object gains optional `charge` / `radical` (aligned with Indigo).
- **Tests** — unit tests for serialize/deserialize and placement helpers; `verify-ketcher` for visible rendering.
- **Memory bank (at archive)** — new feature file; likely `domain.md`, `glossary.md`, and a KET formats note.
