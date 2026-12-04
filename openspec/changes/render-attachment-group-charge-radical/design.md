# Design

## Context

See proposal.md for motivation. Today `AttachmentGroup` only holds `atomIds` / geometry; `KetAttachmentGroup` is `{ id, atoms }`; fromKet/toKet ignore charge/radical. Occupied vs unoccupied is already known via `isAttachmentGroupWithHapticBond`. AG rendering lives in `ReAttachmentGroup` + `attachmentGroupRender.ts` (center marker only). Atom charge/radical drawing in `reatom.ts` (`showCharge` / `showRadical`) is the glyph reference, not the placement model.

Ticket #12534’s discrete tilt quadrants for occupied AGs are superseded by continuous bond-relative rotation (product clarification). “Hover black instead of gray” is interpreted as default marker stroke gray → black; hover stays `#0097A8`.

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

- `AG_LABEL_OFFSET_FACTOR = 0.55` × marker outer radius (`20.5 * (atomSelectionPlateRadius * 2 / 43)`, same scale as the marker).
- Charge at `+perp * offset + along * offset`; radical at `-perp * offset + along * offset`.

Multiple haptic bonds: first bond in `struct.bonds` iteration where type is haptic and an endpoint is this AG id (same “first found” rule as clarified for Struct).

Font: `fontszsubInPx * AG_CHARGE_FONT_SCALE` with `AG_CHARGE_FONT_SCALE = 0.75`. Radical glyphs reuse `draw.radicalBullet` / `draw.radicalCap`.

**Alternative:** discrete tilt 0/−90/180/90 from ticket — rejected per product; continuous rotation matches “labels stick to the bond”.

### Decision 3 — Unoccupied: binary free quadrant + priority + top fallback

Quadrants are axis-aligned relative to the AG center (top / bottom / left / right). A quadrant is free if no bond segment and no atom center intersects a probe region for that quadrant (use `Box2Abs.segmentIntersection` / point-in-box style tests against nearby bonds and atoms; exclude the AG’s own center marker extent as needed). Selection order: top → bottom → left → right among free; if none free, top.

Within the chosen quadrant, map occupied “up” to the quadrant’s outward unit vector and apply the same left-radical / right-charge offsets.

**Alternative:** continuous least-overlap score — deferred; detection cost is the same, scoring adds undefined metrics; free + fallback is enough.

### Decision 4 — Draw labels from `ReAttachmentGroup.show`, not by piggybacking `ReAtom`

AG is already a `ReBondEndpoint` with its own show path. Add charge/radical drawing next to the marker in `show` / shared helpers under `attachmentGroupRender` (or a small colocated helper module), so occupied/unoccupied share glyph code but differ only in anchor/orientation. Respect `options.showCharge` for the charge label the same way atoms do; radical follows atom visibility conventions already used for radicals (draw when non-zero).

### Decision 5 — Marker appearance constants

- Default stroke: change `ATTACHMENT_GROUP_MARKER_COLOR` from `#B4B9D6` to black (`#000000` or the standard structure stroke).
- Hover: keep `ATTACHMENT_GROUP_MARKER_HOVER_COLOR = '#0097A8'`; give the marker background a semi-transparent fill on hover states (`hovered` / `connectedHovered`) instead of opaque white—e.g. `rgba(0, 151, 168, 0.15)` or white at ~50% opacity per mockup once verified in-app. Tune under a named constant.

## Risks / Trade-offs

- **[Risk] Free-quadrant probe false positives/negatives on dense rings** → Mitigation: unit-test geometric cases (bond through each quadrant; all blocked); adjust probe size with marker radius.
- **[Risk] Offset/font constants disagree with UX mockups** → Mitigation: named constants; adjust after `verify-ketcher` screenshots.
- **[Risk] Paste/clone omit new fields** → Mitigation: extend `clone` and any paste mapping that constructs `AttachmentGroup`; cover in serializer and entity unit tests.
- **[Trade-off] No edit UI** → Users can only see file-provided values until a later change; accepted for this ticket.

## Migration Plan

No migration. Older KET without the keys loads as charge 0 / radical 0. New keys are optional and ignored by older Ketcher versions that do not read them (they already drop unknown keys today by not modeling them).

## Open Questions

- Exact hover fill opacity / color token vs mockup pixels — finalize during `verify-ketcher`, not a spec blocker.
