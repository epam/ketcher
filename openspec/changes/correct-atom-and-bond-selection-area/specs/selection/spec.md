## ADDED Requirements

### Requirement: Bond highlight does not cover unselected atoms
In molecules mode, the system SHALL draw the highlight of a selected bond only between the bond's two end points, without extending over the atoms at its ends.

#### Scenario: Bond selected, atom not selected
- **WHEN** a bond is selected and one of its atoms is not
- **THEN** the highlight stops at that end of the bond, and the unselected atom and the end of the bond line stay visible and do not look selected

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

### Requirement: Highlight shape does not change what a click selects
The system SHALL select the same atom or bond for a given click or hover position as before the highlight shape changed.

#### Scenario: Clicking near the end of a bond
- **WHEN** the user clicks on a bond near one of its atoms, at a position that selected the bond before this change
- **THEN** the same bond is selected
