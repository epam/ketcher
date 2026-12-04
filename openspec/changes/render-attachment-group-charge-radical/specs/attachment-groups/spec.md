# Spec Delta

## Purpose

Attachment groups represent the π system of a haptic ligand. This capability covers keeping their charge and radical across KET load/save, drawing those labels for occupied and unoccupied groups, and the center-marker default and hover appearance.

## ADDED Requirements

### Requirement: Persist attachment-group charge and radical in KET

The system SHALL store optional integer `charge` and `radical` on each attachment group, independent of member atoms, and round-trip them in KET. Keys equal to 0 SHALL NOT be written. Radical uses the atom encoding (0–3).

#### Scenario: Load charge and radical from KET

- **WHEN** a KET file contains an attachment group with `"charge": -1` and `"radical": 2`
- **THEN** the loaded attachment group holds charge −1 and radical doublet

#### Scenario: Omit zero keys on save

- **WHEN** an attachment group has charge 0 and radical 0
- **THEN** the written KET attachment-group object does not include `charge` or `radical`

#### Scenario: Round-trip non-zero values

- **WHEN** a structure with a charged or radical-bearing attachment group is saved to KET and loaded again
- **THEN** the charge and radical values are unchanged

---

### Requirement: Occupied attachment-group labels follow the haptic bond

When an attachment group has at least one haptic bond, the system SHALL place its non-zero charge and radical labels relative to that bond under continuous rotation. The driving bond SHALL be the first haptic bond found on that group in the structure.

#### Scenario: Labels follow the haptic bond

- **WHEN** an occupied attachment group has a non-zero charge and/or radical and the haptic bond direction changes
- **THEN** the charge and radical labels keep their relative placement about the bond and rotate with it

#### Scenario: Multiple haptic bonds

- **WHEN** an attachment group is an endpoint of more than one haptic bond
- **THEN** label orientation uses the first haptic bond found on that group in the structure

#### Scenario: Missing charge or radical

- **WHEN** only one of charge or radical is non-zero
- **THEN** only that label is drawn

---

### Requirement: Occupied label left/right and typography

With the haptic bond directed from the group center toward the other endpoint as “up”, radical SHALL sit to the left and charge to the right on the outward side. Charge text SHALL use a font smaller than the regular atom charge font. Radical SHALL use the same glyph style as atom radicals.

#### Scenario: Base orientation places radical left and charge right

- **WHEN** the haptic bond points up from the attachment-group center
- **THEN** the radical label is on the left and the charge label is on the right of the outward side

---

### Requirement: Unoccupied attachment-group free-quadrant placement

When an attachment group has no haptic bond, the system SHALL place non-zero charge and radical labels in a free axis-aligned quadrant (top, bottom, left, right). A quadrant is free when no bond or atom passes through it. Preference SHALL be top, then bottom, then left, then right; if none are free, top.

#### Scenario: Prefer a free top quadrant

- **WHEN** an unoccupied attachment group has charge and/or radical and the top quadrant is free
- **THEN** the labels are drawn in the top quadrant

#### Scenario: Skip blocked higher-priority quadrants

- **WHEN** the top quadrant is blocked and the bottom quadrant is free
- **THEN** the labels are drawn in the bottom quadrant

#### Scenario: Fallback when every quadrant is blocked

- **WHEN** no quadrant is free
- **THEN** the labels are drawn in the top quadrant

---

### Requirement: Unoccupied quadrant-internal label layout

Within the chosen unoccupied quadrant, radical SHALL sit to the left and charge to the right relative to that quadrant’s outward direction. Charge font size SHALL match the occupied attachment-group charge font.

#### Scenario: Outward mapping keeps radical left and charge right

- **WHEN** labels are drawn in a free quadrant of an unoccupied attachment group
- **THEN** radical is on the left and charge on the right relative to the quadrant’s outward direction

---

### Requirement: Attachment-group marker default and hover appearance

The unoccupied attachment-group center marking in its default (non-hover, non-selected) state SHALL use a black stroke instead of gray. On hover, both occupied and unoccupied attachment groups SHALL show a semi-transparent background behind the center marking. Hover accent color SHALL remain the existing editor hover color.

#### Scenario: Default marker is black

- **WHEN** an unoccupied attachment group is shown and is not hovered or selected
- **THEN** the center marking stroke is black

#### Scenario: Hover shows a semi-transparent background

- **WHEN** the user hovers an occupied or unoccupied attachment group
- **THEN** the center marking shows a semi-transparent background and the existing hover accent
