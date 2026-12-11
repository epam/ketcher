## ADDED Requirements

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
