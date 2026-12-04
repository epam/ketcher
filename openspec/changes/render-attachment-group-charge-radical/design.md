# Design

## Context

See proposal.md for motivation. Today `AttachmentGroup` only holds `atomIds` / geometry; `KetAttachmentGroup` is `{ id, atoms }`; fromKet/toKet ignore charge/radical. Occupied vs unoccupied is already known via `isAttachmentGroupWithHapticBond`. AG rendering lives in `ReAttachmentGroup` + `attachmentGroupRender.ts` (center marker only). Atom charge/radical drawing in `reatom.ts` (`showCharge` / `showRadical`) is the glyph reference, not the placement model.

Ticket #12534’s discrete tilt quadrants for occupied AGs are superseded by continuous bond-relative rotation (product clarification). Product follow-up: unoccupied AG markers are always black (default and hover), sized 41×41, with 95% background opacity; occupied hover stays `#0097A8`.

## Goals / Non-Goals

**Goals:**

- Domain + KET persistence for AG `charge` / `radical`.
- Placement helpers and rendering for occupied (bond-relative) and unoccupied (free quadrant) cases.
- Marker default color and hover semi-transparent fill.

**Non-Goals:**

- UI / tools / dialogs to edit AG charge or radical.
- MOL/CDX round-trip inside Ketcher (Indigo).
- Redistributing AG charge onto member atoms, or using it in formula/valence.
- Changing atom charge/radical rendering.

## Decisions

### Decision 1 — Extend `AttachmentGroup` and KET types; reuse atom radical encoding

Add `charge: number` (default 0) and `radical: number` (default 0, range 0–3) to `AttachmentGroup` / `AttachmentGroupAttributes`, clone them, and mirror optional keys on `KetAttachmentGroup`. fromKet reads them with `ifDef`-style defaults; toKet writes only when non-zero (match Indigo). Invalid radical outside 0–3: prefer rejecting or clamping consistently with how atom KET keys are handled in the same serializers—follow the existing atom path rather than inventing a second policy.

**Alternative:** keep charge/radical only on a render-side cache — rejected; paste/clone/undo need the model fields, and Indigo already owns them on the group.

### Decision 2 — Occupied placement: continuous angle from the first haptic bond

`along = normalize(otherEndpoint.pp - ag.pp)`; `perp = (-along.y, along.x)`. Base offsets (canvas space, after model→canvas):

- `AG_LABEL_OFFSET_FACTOR = 0.48` × marker outer radius (`20.5 * (atomSelectionPlateRadius * 2 / 41)`, same scale as the marker).
- Charge at `+perp * offset + along * offset`; radical at `-perp * offset + along * offset`.

Multiple haptic bonds: first bond in `struct.bonds` iteration where type is haptic and an endpoint is this AG id (same “first found” rule as clarified for Struct).

Font: `fontszsubInPx * AG_CHARGE_FONT_SCALE` with `AG_CHARGE_FONT_SCALE = 0.6`. Radical glyphs reuse `draw.radicalBullet` / `draw.radicalCap` with `lineWidth * AG_RADICAL_SCALE` (`0.6`).

**Alternative:** discrete tilt 0/−90/180/90 from ticket — rejected per product; continuous rotation matches “labels stick to the bond”.

### Decision 3 — Unoccupied: binary free quadrant + priority + top fallback

Quadrants are axis-aligned relative to the AG center (top / bottom / left / right). A quadrant is free if no bond segment and no atom center intersects a probe region for that quadrant (use `Box2Abs.segmentIntersection` / point-in-box style tests against nearby bonds and atoms; exclude the AG’s own center marker extent as needed). Selection order: top → bottom → left → right among free; if none free, top.

Within the chosen quadrant, map occupied “up” to the quadrant’s outward unit vector and apply the same left-radical / right-charge offsets.

**Alternative:** continuous least-overlap score — deferred; detection cost is the same, scoring adds undefined metrics; free + fallback is enough.

### Decision 4 — Draw labels from `ReAttachmentGroup.show`, not by piggybacking `ReAtom`

AG is already a `ReBondEndpoint` with its own show path. Add charge/radical drawing next to the marker in `show` / shared helpers under `attachmentGroupRender` (or a small colocated helper module), so occupied/unoccupied share glyph code but differ only in anchor/orientation. Respect `options.showCharge` for the charge label the same way atoms do; radical follows atom visibility conventions already used for radicals (draw when non-zero).

### Decision 5 — Marker appearance constants

- Unoccupied glyph: keep the default unoccupied icon (gapped cross + circle) in every unoccupied state — never switch to the connected glyph.
- Unoccupied glyph stroke: black (`#000000`) in default, hover, and selected — never gray (`#B4B9D6`).
- Unoccupied plain hover: do not re-draw the marker (avoids covering charge/radical); only the member-atoms hover outline.
- Haptic bond tool targeting an unoccupied AG (`hapticTargeted`): teal stroke/outline (`#0097A8`), still the unoccupied icon; fill stays white. Charge/radical labels also tint teal while highlighted (`connectedHovered` / `hapticTargeted`).

- Marker size: `AG_MARKER_VIEWBOX_SIZE = 41` (was 43); outer radius stays `20.5` so the circle fills the 41×41 box.
- Marker fill: always paper/white at 95% opacity in every hover/default state (never teal fill).
- Charge/radical labels draw on `additionalInfo` (above `data`) so marker overlays cannot cover them.
- Occupied hover: teal stroke/outline (`#0097A8`); fill stays white at 95%.

## Risks / Trade-offs

- **[Risk] Free-quadrant probe false positives/negatives on dense rings** → Mitigation: unit-test geometric cases (bond through each quadrant; all blocked); adjust probe size with marker radius.
- **[Risk] Offset/font constants disagree with UX mockups** → Mitigation: named constants; adjust after `verify-ketcher` screenshots.
- **[Risk] Paste/clone omit new fields** → Mitigation: extend `clone` and any paste mapping that constructs `AttachmentGroup`; cover in serializer and entity unit tests.
- **[Trade-off] No edit UI** → Users can only see file-provided values until a later change; accepted for this ticket.

## Migration Plan

No migration. Older KET without the keys loads as charge 0 / radical 0. New keys are optional and ignored by older Ketcher versions that do not read them (they already drop unknown keys today by not modeling them).

## Open Questions

- None open for marker appearance after the product follow-up (black unoccupied always; 41×41; 95% background; occupied hover teal unchanged).
