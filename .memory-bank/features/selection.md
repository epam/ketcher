# Selection & Manipulation

## Purpose

Before editing, moving, deleting, or transforming parts of a drawing, the user must be able to select exactly the atoms, bonds, structures, or other objects they intend to act on — and then move, rotate, flip, or erase them.

## Requirements

Selection is reversible and non-destructive; manipulation acts only on the current selection and is undoable.

### Requirement: Selecting a single atom

The system SHALL ensure that only that atom becomes selected.

#### Scenario: Selecting a single atom

- **WHEN** the user clicks an atom with the _Rectangle_ or _Lasso_ tool
- **THEN** only that atom becomes selected

### Requirement: Adding to a selection

The system SHALL ensure that those items are added to the current selection without clearing it.

#### Scenario: Adding to a selection

- **WHEN** the user `Shift-click`s additional atoms or bonds
- **THEN** those items are added to the current selection without clearing it

### Requirement: Moving a selection

The system SHALL ensure that all selected atoms, bonds, and objects move together preserving their relative geometry.

#### Scenario: Moving a selection

- **WHEN** the user drags a multi-atom selection
- **THEN** all selected atoms, bonds, and objects move together preserving their relative geometry

### Requirement: Rotating with and without a selection

The system SHALL ensure that only the selected objects rotate; if nothing or everything is selected the whole canvas rotates.

#### Scenario: Rotating with and without a selection

- **WHEN** the user rotates while a subset is selected
- **THEN** only the selected objects rotate; if nothing or everything is selected the whole canvas rotates

### Requirement: Erasing a selection

The system SHALL ensure that all selected elements are removed as a single undoable step.

#### Scenario: Erasing a selection

- **WHEN** the user presses `Delete` with a selection active
- **THEN** all selected elements are removed as a single undoable step

### Requirement: Placing a static drawing object

The system SHALL ensure that the newly created object remains on the canvas and the saved selection tool becomes active regardless of the user's _Reset to Select_ setting.

#### Scenario: Placing a static drawing object

- **WHEN** the user places text, an image, any reaction arrow other than the
  Multi-Tailed Arrow, a reaction plus, or a simple shape
- **THEN** the newly created object remains on the canvas and the saved
  selection tool becomes active regardless of the user's _Reset to Select_
  setting

### Requirement: Restoring the Fragment Selection tool

The system SHALL ensure that _Fragment Selection_ remains active and retains its part-of-molecule selection behavior.

#### Scenario: Restoring the Fragment Selection tool

- **WHEN** the user selects _Fragment Selection_ in the micromolecules editor and reloads the page
- **THEN** _Fragment Selection_ remains active and retains its part-of-molecule selection behavior

### Requirement: Auto-scrolling while dragging a selection near the canvas edge

The system SHALL scroll the canvas continuously while the user drags a selection near a canvas edge.

#### Scenario: Auto-scrolling while dragging a selection near the canvas edge

- **WHEN** the user drags a selection and the cursor moves within 15 px of any edge of the canvas wrapper (in any layout mode: sequence, flex, or snake)
- **THEN** the canvas scrolls continuously in that direction at a constant speed until the cursor moves away from the edge or the mouse button is released
- **AND** scrolling is synchronized with the browser repaint cycle for smooth, jank-free movement

### Requirement: Bond highlight does not cover unselected atoms

In molecules mode, the system SHALL draw the highlight of a selected bond only between the bond's two end points, without extending over the atoms at its ends.

#### Scenario: Bond selected, atom not selected

- **WHEN** a bond is selected and one of its atoms is not
- **THEN** the highlight stops at that end of the bond, and the unselected atom and the end of the bond line stay visible and do not look selected

#### Scenario: Two bonds share an unselected atom

- **WHEN** two selected bonds share an atom that is not selected
- **THEN** a visible gap, about a fifth of the bond length, remains between their highlights at that atom

#### Scenario: Bond selected at a small zoom level

- **WHEN** bonds of a ring are selected, one atom of the ring is not, and the canvas is zoomed out
- **THEN** the unselected atom can still be told apart from the selected atoms

#### Scenario: Bond selected next to a labelled atom

- **WHEN** a bond is selected and its atom, which has a visible label such as `O` or `N`, is not
- **THEN** the highlight does not reach into the label

### Requirement: Selected atoms keep a rounded highlight

In molecules mode, the system SHALL show the rounded highlight at each selected atom, and SHALL NOT show it at an atom that is not selected.

#### Scenario: Bond and atom both selected

- **WHEN** a bond and an atom at one of its ends are selected
- **THEN** the highlight of the bond and the highlight of the atom join without a gap, and the end of the bond at that atom is rounded

#### Scenario: Atom selected, its bonds not

- **WHEN** an atom is selected and its bonds are not
- **THEN** only the atom shows a highlight

### Requirement: Bond hover highlight does not cover unselected atoms

In molecules mode, the system SHALL draw the hover highlight of a bond in the same shape as its selection highlight, ending at the bond's end points.

#### Scenario: Hovering a bond

- **WHEN** the user moves the pointer over a bond with a selection tool
- **THEN** the hover highlight covers the bond between its end points, and the atoms at its ends do not look hovered

### Requirement: Selection and hover highlight is narrow and outlined

In molecules mode, the system SHALL draw the highlight of a bond as a band about a quarter as wide as the bond is long (at the default bond and font settings), and the highlight of an unlabelled atom as a circle about 1.6 times as wide as that band. A selected atom or bond SHALL have a thin outline in a darker green than its fill.

#### Scenario: Bond selected

- **WHEN** a bond is selected
- **THEN** its highlight is a narrow band with a thin darker-green outline

#### Scenario: Joined highlights

- **WHEN** several selected atoms and bonds touch each other
- **THEN** their highlights form one joined shape, and the outline runs only along the outer edge of that shape, with no line across the overlaps

#### Scenario: Hovering a bond or an atom

- **WHEN** the user moves the pointer over a bond or an unlabelled atom with a selection tool
- **THEN** the hover highlight has the same narrow shape, with the hover outline colour

### Requirement: A bond can be selected anywhere within its outline

The system SHALL let the user select a bond by clicking anywhere within its full outline, including the rounded ends that reach past the drawn highlight.

#### Scenario: Clicking near the end of a bond

- **WHEN** the user clicks on a bond within its rounded end, past the end of the drawn highlight
- **THEN** that bond is selected

## User interaction

- **Selection tools** — _Rectangle Selection_, _Lasso_, _Structure (whole-object) Selection_, and _Fragment Selection_. Cycle between them with `Escape`.
  - Single atom/bond: click it with the _Rectangle_ or _Lasso_ tool.
  - Whole structure: use the _Structure Selection_ tool, drag a marquee, or `Ctrl-click` with _Lasso_/_Rectangle_.
  - Part of a molecule: use the _Fragment Selection_ tool and click one side of a bond.
  - Multiple objects: `Shift-click` to add to the selection, or drag a marquee; `Ctrl+Shift-click` selects several whole structures.
  - The last selected tool is restored after a page reload independently for the micro- and macromolecules editors.
- **Deselect** — click empty canvas, or `Mod+Shift+a`. Select everything with `Mod+a`.
- **Move** — drag a selection to move all its members together.
- **Rotate** — the _Rotate tool_ (`Alt+r`) rotates the selection (or the whole canvas if nothing/everything is selected) in a default 15° step; hold `Ctrl` for 1° steps. `Alt+H` / `Alt+V` orient a selected bond horizontally / vertically.
- **Flip** — Horizontal Flip (`Alt+H`) and Vertical Flip (`Alt+V`) mirror the selection, or each structure individually when nothing/everything is selected.
- **Erase** — the _Erase tool_ (`Delete` / `Backspace`) removes hovered or selected elements.
- **Highlight** — right-click atoms/bonds to apply one of eight highlight colours.
- **One-shot drawing tools** — after placing text, an image, any reaction arrow
  other than the Multi-Tailed Arrow, a reaction plus, or a simple shape, the
  editor returns to the user's saved selection tool regardless of the user's
  _Reset to Select_ setting. The Multi-Tailed Arrow tool remains active so
  several related arrows can be placed consecutively.

## Guarantees

- Deleting a bond does not delete its atoms unless they become disconnected fragments per the tool's rules; each manipulation is one atomic undo entry.
- Selection state is purely a view concern and never alters the chemical model.
- Auto-scroll during selection drag is active in all macromolecules layout modes (sequence, flex, snake); it is disabled for the Lasso selection tool.

## Limitations

- Functional groups / abbreviated S-groups can only be selected as a whole entity — they are moved, rotated, or deleted as one unit and cannot be partially selected.
- Available across **both modes**, but the macromolecules editor exposes its own selection set (rectangle, lasso, structure) and disables the eraser in sequence layout mode.

## Related

- Engine: [editor-engine](../modules/editor-engine.md)
- See also: [clipboard](./clipboard.md), [undo-redo](./undo-redo.md)
