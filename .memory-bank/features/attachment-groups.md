# Attachment Groups

## Purpose

An attachment group is the π system of a haptic ligand. Chemists need its charge and radical kept with the group (not on a single atom), shown next to the group center marking, and preserved when a structure is saved and loaded as KET.

## Requirements

### Requirement: Persist attachment-group charge and radical in KET

The system SHALL store optional integer charge and radical on each attachment group, independent of member atoms, and round-trip them in KET. Keys equal to 0 SHALL NOT be written. Radical uses the same encoding as atoms (0 none, 1 singlet, 2 doublet, 3 triplet).

#### Scenario: Load charge and radical from KET

- **WHEN** a KET file contains an attachment group with charge −1 and radical 2
- **THEN** the loaded attachment group holds charge −1 and radical doublet

#### Scenario: Omit zero keys on save

- **WHEN** an attachment group has charge 0 and radical 0
- **THEN** the written KET attachment-group object does not include charge or radical

#### Scenario: Round-trip non-zero values

- **WHEN** a structure with a charged or radical-bearing attachment group is saved to KET and loaded again
- **THEN** the charge and radical values are unchanged

### Requirement: Occupied attachment-group labels follow the haptic bond

When an attachment group has at least one haptic bond, the system SHALL place its non-zero charge and radical labels relative to that bond, snapped to the nearest axis-aligned quadrant (top, bottom, left, right). The driving bond SHALL be the first haptic bond found on that group in the structure.

#### Scenario: Labels follow the haptic bond quadrant

- **WHEN** an occupied attachment group has a non-zero charge and/or radical and the haptic bond direction changes across quadrants
- **THEN** the charge and radical labels snap to the matching quadrant about the bond

#### Scenario: Multiple haptic bonds

- **WHEN** an attachment group is an endpoint of more than one haptic bond
- **THEN** label orientation uses the first haptic bond found on that group in the structure

#### Scenario: Missing charge or radical

- **WHEN** only one of charge or radical is non-zero
- **THEN** only that label is drawn

### Requirement: Occupied label left/right and typography

With the haptic bond directed from the group center toward the other endpoint as “up”, radical SHALL sit to the left and charge to the right on the outward side. Charge text SHALL use a font smaller than the regular atom charge font. Radical SHALL use the same glyph style as atom radicals.

#### Scenario: Base orientation places radical left and charge right

- **WHEN** the haptic bond points up from the attachment-group center
- **THEN** the radical label is on the left and the charge label is on the right of the outward side

### Requirement: Unoccupied attachment-group bond-clearance placement

When an attachment group has no haptic bond, the system SHALL place non-zero charge and radical labels in the axis-aligned quadrant (top, bottom, left, right) whose label anchors have the greatest clearance from member-bond geometry, counting a double or triple bond’s inner stroke offset toward the group center. Labels SHALL NOT sit in the V interior next to a double bond when another quadrant is clearer.

#### Scenario: Unoccupied bent AG opens upward

- **WHEN** an unoccupied bent attachment group opens upward (terminals above the center, vertex below) and has charge and/or radical
- **THEN** charge and radical are not placed in the top or right quadrant next to the double bond

#### Scenario: Unoccupied propene after KET Y-flip (apex above center)

- **WHEN** an unoccupied bent attachment group has its apex above the center (as after KET import of a propene-like ligand) and has charge and/or radical
- **THEN** charge and radical are placed in the bottom quadrant (open side), not toward the apex onto the double bond

#### Scenario: Unoccupied bent AG rotated

- **WHEN** an unoccupied bent attachment group is rotated so the open side is top or bottom and has charge and/or radical
- **THEN** charge and radical are placed on that open side, away from the bond-occupied arms

### Requirement: Unoccupied quadrant-internal label layout

Within the chosen unoccupied quadrant, radical SHALL sit to the left and charge to the right relative to that quadrant’s outward direction. Charge font size SHALL match the occupied attachment-group charge font.

#### Scenario: Outward mapping keeps radical left and charge right

- **WHEN** labels are drawn for an unoccupied attachment group
- **THEN** radical is on the left and charge on the right relative to the quadrant’s outward direction

### Requirement: Attachment-group marker default and hover appearance

The unoccupied attachment-group center marking SHALL keep the unoccupied icon (gapped cross + circle) in every unoccupied state. It SHALL use a black glyph stroke in default, plain hover, and selected states, not gray. Plain hovering an unoccupied marker SHALL NOT cover charge or radical labels. When the haptic bond tool targets an unoccupied attachment group, the marker SHALL use the teal accent and outline without changing the icon. In every non-selected marker state, including hover and haptic targeting for occupied and unoccupied groups, the marker fill SHALL stay white at 95% opacity (never teal fill). Charge and radical labels SHALL remain visible above marker overlays. The marker view box SHALL be 41×41 units. Occupied attachment groups SHALL keep the existing editor hover accent stroke.

#### Scenario: Unoccupied default stays black

- **WHEN** an unoccupied attachment group is shown and is not haptic-targeted
- **THEN** the center marking glyph stroke is black

#### Scenario: Plain hover does not cover charge and radical

- **WHEN** the user hovers an unoccupied attachment group that has charge and radical
- **THEN** the charge and radical labels remain visible

#### Scenario: Haptic targeting keeps icon and uses teal stroke with white fill

- **WHEN** the haptic bond tool is active and the user presses or targets an unoccupied attachment group
- **THEN** the center marking keeps the unoccupied icon, uses the teal accent and outline, and keeps a white fill

#### Scenario: Highlight tints charge and radical teal

- **WHEN** an attachment group is highlighted for haptic connection or targeting and shows charge and radical
- **THEN** the charge and radical labels use the teal highlight color

#### Scenario: Marker background stays white at 95%

- **WHEN** an attachment group marker uses the paper/white background in default or hover
- **THEN** that background fill is white with 95% opacity

#### Scenario: Occupied hover keeps teal stroke and white fill

- **WHEN** the user hovers an occupied attachment group
- **THEN** the center marking uses the existing hover accent stroke and a white fill

## User interaction

- **Load / save** — opening or pasting KET that carries attachment-group charge or radical shows those labels; saving writes non-zero values back.
- **Occupied groups** — labels sit beside the first haptic bond of the group, snapped to a screen quadrant, radical left and charge right of the outward side.
- **Unoccupied groups** — labels sit in the clearest of the four quadrants around the center marking.
- **Hover / haptic tool** — unoccupied markers stay black; fill stays white at 95%; haptic targeting uses teal stroke without changing the unoccupied icon.

## Guarantees

- Attachment-group charge and radical are independent of member-atom charges and radicals.
- Zero charge and radical are omitted from KET output.
- Clipboard paste of a structure that includes attachment groups preserves charge and radical on those groups.

## Limitations

- This is a **molecules-mode** feature. There is no editor UI yet to set attachment-group charge or radical; values come from KET (and from formats Indigo maps onto the group, such as MOL V3000 `*` CHG/RAD, when Indigo supports them).
- MOL and CDX round-trip of these properties is owned by Indigo; Ketcher persists them in KET.
- Gross formula, molecular weight, and valence do not treat attachment-group charge as an atom charge.

## Related

- Engine: [rendering](../modules/rendering.md) · Model: [domain.md](../domain.md) (Attachment Group)
- Formats: [KET 2.0](../formats/ket-2.0-specification.md)
- See also: [bond-editing](./bond-editing.md), [import-export](./import-export.md)
