## ADDED Requirements

### Requirement: Revert to Default option visibility on library cards

A monomer library card's three-dot menu SHALL show a `Revert to Default...` option only for an **edited monomer**: a non-ambiguous monomer that shares its type and code with a monomer in the bundled default library, and whose content has since been superseded through "Edit."

#### Scenario: Edited monomer card has a Revert to Default option

- **WHEN** the user opens the three-dot menu on a card for a monomer that was edited and saved without changing its type or code
- **THEN** a `Revert to Default...` option is shown in the menu

#### Scenario: Untouched default monomer card has no Revert to Default option

- **WHEN** the user opens the three-dot menu on a card for a monomer that ships with the bundled default library and has never been edited
- **THEN** no `Revert to Default...` option is shown in the menu

#### Scenario: User-made monomer card has no Revert to Default option

- **WHEN** the user opens the three-dot menu on a card for a monomer created via the Monomer Creation Wizard that has no bundled default counterpart
- **THEN** no `Revert to Default...` option is shown in the menu

### Requirement: Immediate revert when the monomer is unused and preset-compatible

When an edited monomer is neither placed on the canvas nor participates in any library preset, clicking `Revert to Default...` SHALL replace it with the bundled default version immediately, without a confirmation modal.

#### Scenario: Revert with no canvas instances and no preset participation

- **WHEN** the user clicks `Revert to Default...` on an edited monomer that has no instances on the canvas and participates in no preset
- **THEN** the library entry is replaced with the bundled default version immediately
- **AND** no confirmation modal is shown

### Requirement: Confirmation when the monomer is present on canvas

When an edited monomer being reverted has at least one instance on the canvas and either participates in no preset or participates only in presets the bundled default version can still satisfy, a confirmation modal titled "Monomer present on canvas" SHALL be shown with the message "Reverting the monomer in the library will not change the instances of the monomer present on canvas. Do you wish to proceed?", offering "Yes" and "Cancel" (default) options.

#### Scenario: Confirming revert of a monomer present on canvas

- **WHEN** the user clicks `Revert to Default...` on an edited monomer that has at least one instance on the canvas, participates in no preset, and then clicks "Yes" in the resulting modal
- **THEN** the library entry is replaced with the bundled default version
- **AND** its instances already placed on the canvas remain unchanged

#### Scenario: Cancelling revert of a monomer present on canvas

- **WHEN** the user clicks `Revert to Default...` on an edited monomer that has at least one instance on the canvas, participates in no preset, and then clicks "Cancel" (or dismisses the modal)
- **THEN** the library entry is not reverted
- **AND** the library and canvas are left unchanged

### Requirement: Confirmation when the default version can still satisfy the monomer's preset participation

When an edited monomer being reverted participates in at least one library preset, has no instances on the canvas, and the bundled default version keeps every attachment point the edited monomer currently has, a confirmation modal titled "Monomer participates in a preset" SHALL be shown with the message "Reverting this monomer will change the library presets it participates in. Do you wish to proceed?", offering "Yes" and "Cancel" (default) options.

#### Scenario: Confirming revert of a monomer that participates in a satisfiable preset

- **WHEN** the user clicks `Revert to Default...` on an edited monomer that has no canvas instances, participates in one or more presets the default version can still satisfy, and then clicks "Yes" in the resulting modal
- **THEN** the library entry is replaced with the bundled default version
- **AND** the presets it participates in now use that default version

#### Scenario: Cancelling revert of a monomer that participates in a satisfiable preset

- **WHEN** the user clicks `Revert to Default...` on an edited monomer that has no canvas instances, participates in one or more presets the default version can still satisfy, and then clicks "Cancel" (or dismisses the modal)
- **THEN** the library entry is not reverted

### Requirement: Blocking error when the default version cannot satisfy the monomer's preset participation

When an edited monomer being reverted participates in at least one library preset, and the bundled default version lacks an attachment point the edited monomer currently has, clicking `Revert to Default...` SHALL show an error modal titled "Monomer participates in a preset" with the message "Reverting is not allowed as the library default monomer cannot participate in the same presets because it lacks needed attachment points.", offering only an "OK" option. This outcome takes precedence over the canvas-presence and satisfiable-preset confirmations: it is shown whenever it applies, regardless of whether the monomer is also on canvas.

#### Scenario: Revert blocked by incompatible preset participation

- **WHEN** the user clicks `Revert to Default...` on an edited monomer that participates in a preset and the bundled default version is missing an attachment point the edited monomer currently has
- **THEN** the error modal is shown
- **AND** the library entry is not reverted

#### Scenario: Incompatible preset participation takes precedence over canvas presence

- **WHEN** the user clicks `Revert to Default...` on an edited monomer that has instances on the canvas, participates in a preset, and the bundled default version is missing an attachment point the edited monomer currently has
- **THEN** only the error modal for incompatible preset participation is shown
- **AND** the library entry is not reverted

### Requirement: Combined confirmation when both conditions apply and the preset participation is satisfiable

When an edited monomer being reverted has at least one instance on the canvas and also participates in at least one library preset that the bundled default version can still satisfy, a confirmation modal titled "Monomer present on canvas and participates in a preset" SHALL be shown with the message "Reverting the monomer will not cause instances of this monomer on canvas to be changes, but will change all library presets it participates in. Do you wish to proceed?", offering "Yes" and "Cancel" (default) options.

#### Scenario: Confirming combined revert

- **WHEN** the user clicks `Revert to Default...` on an edited monomer that has canvas instances and participates in one or more satisfiable presets, and then clicks "Yes" in the resulting modal
- **THEN** the library entry is replaced with the bundled default version
- **AND** its canvas instances remain unchanged
- **AND** the presets it participates in now use that default version

#### Scenario: Cancelling combined revert

- **WHEN** the user clicks `Revert to Default...` on an edited monomer that has canvas instances and participates in one or more satisfiable presets, and then clicks "Cancel" (or dismisses the modal)
- **THEN** the library entry is not reverted
- **AND** neither the library nor the canvas is affected

### Requirement: Reverting never changes canvas instances

In every outcome that performs a revert, existing canvas instances of the reverted monomer SHALL remain exactly as they were before the revert.

#### Scenario: Canvas instances survive a revert unchanged

- **WHEN** an edited monomer with instances on the canvas is successfully reverted to its bundled default version, by any of the outcomes that allow the revert to proceed
- **THEN** the canvas instances are not replaced, relabeled, or otherwise modified

### Requirement: Reverting clears the monomer's edited status

After a successful revert, the monomer SHALL no longer be treated as an edited monomer: its library entry's content matches the bundled default version, and `Revert to Default...` is no longer shown for it until it is edited again.

#### Scenario: Revert to Default option disappears after reverting

- **WHEN** the user successfully reverts an edited monomer and reopens its library card's three-dot menu
- **THEN** no `Revert to Default...` option is shown

### Requirement: Reverting closes the library-card context menu

Whenever `Revert to Default...` performs a revert — whether immediately or after a confirmation modal's "Yes" — the library card's three-dot menu SHALL close.

#### Scenario: Menu closes after an immediate revert

- **WHEN** the user clicks `Revert to Default...` on a monomer that is neither on canvas nor in a preset
- **THEN** the revert happens immediately and the three-dot menu closes

#### Scenario: Menu closes after a confirmed revert

- **WHEN** the user clicks `Revert to Default...`, a confirmation modal appears, and the user clicks "Yes"
- **THEN** the revert happens and the three-dot menu closes

### Requirement: Reverting leaves no persisted trace of the edit

A successful revert SHALL NOT be persisted as its own record. Instead, the edit(s) that caused the monomer to diverge from the bundled default SHALL be removed from persisted storage, so that nothing about this monomer remains stored once it is reverted. Edits and creations of other monomers already in storage SHALL be unaffected.

#### Scenario: A reverted monomer stays on the default version after a reload

- **WHEN** the user successfully reverts an edited monomer and then reloads the application
- **THEN** the monomer is shown in its bundled default state, with no trace of the prior edit

#### Scenario: Other monomers' persisted edits and creations survive a reload after an unrelated revert

- **WHEN** the user has edited or created other monomers, reverts a different, unrelated edited monomer, and then reloads the application
- **THEN** the unrelated monomers still reflect their own edits or creations, unaffected by the revert
