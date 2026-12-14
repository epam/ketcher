# Spec Delta

## Purpose

Defines how the editor contains an unexpected error thrown while its user interface renders, so that a failure in one part does not remove the rest of the editor or the host page, and how such an error is reported to the host application.

## ADDED Requirements

### Requirement: A dialog render error closes only that dialog

When a dialog in molecules mode throws an error while it renders, the editor SHALL close that dialog and keep the canvas, the structure on it, and the toolbars visible and usable.

#### Scenario: Dialog crashes while opening

- **WHEN** the user has a structure on the canvas and opens a dialog that throws an error while rendering
- **THEN** the dialog is closed
- **AND** the canvas still shows the same structure
- **AND** the user can open another dialog and keep editing

### Requirement: A molecules editor render error shows a fallback message

When the molecules editor user interface throws an error while it renders, outside a dialog, the editor SHALL replace its own area with a message that says the editor stopped because of an error and asks the user to reload the page. The message SHALL be shown in the current interface language.

#### Scenario: Editor UI crashes

- **WHEN** a component of the molecules editor throws an error while rendering
- **THEN** the editor area shows the fallback message instead of an empty area
- **AND** content of the host page outside the editor stays visible and usable

### Requirement: A macromolecules editor render error stays inside the editor

When the macromolecules editor throws an error while it renders, the editor SHALL replace only the macromolecules editor area with the fallback message, and SHALL NOT unmount the host application's page.

#### Scenario: Macromolecules editor crashes

- **WHEN** the macromolecules editor throws an error while rendering
- **THEN** the macromolecules editor area shows the fallback message
- **AND** the host page outside the editor stays visible and usable

### Requirement: Caught render errors are reported to the host

For every render error the editor contains, it SHALL call the host's error handler once with the error message, if the host provided one, and SHALL write the error to the Ketcher log. A missing error handler SHALL NOT cause a further error.

#### Scenario: Host provided an error handler

- **WHEN** a render error is contained and the host passed an error handler
- **THEN** the error handler is called once with the error message

#### Scenario: Host provided no error handler

- **WHEN** a render error is contained and the host passed no error handler
- **THEN** the editor still shows its fallback behavior and throws no further error
