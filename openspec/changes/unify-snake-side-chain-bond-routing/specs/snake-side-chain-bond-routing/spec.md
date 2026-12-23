# Spec Delta

## Purpose

Defines unified orthogonal routing, lane separation, outer left/right routing, live drag corner rounding, attachment-point orientation, and on-demand row-gap expansion for side-chain connections displayed in Snake mode.

## ADDED Requirements

### Requirement: Eligible bond categories for orthogonal side-chain routing
In Snake mode, the editor SHALL route covalent side-chain connections (excluding the RNA base R1 to sugar R3 bond), backbone bonds overlapped by another monomer, and hydrogen bonds using the unified orthogonal side-chain router, while preserving each category's visual stroke style.

#### Scenario: Covalent side-chain bond in Snake mode
- **WHEN** two monomers in Snake mode are connected by a side-chain bond other than an RNA base R1 to sugar R3 bond
- **THEN** the bond is drawn as a rounded orthogonal path in the side-chain stroke color

#### Scenario: RNA base R1 to sugar R3 bond stays straight
- **WHEN** an RNA base monomer is connected from R1 to a sugar monomer's R3 in Snake mode
- **THEN** the bond is drawn as a straight line rather than an orthogonal side-chain route

#### Scenario: Overlapped backbone bond in Snake mode
- **WHEN** a backbone bond in Snake mode is overlapped by a monomer
- **THEN** the bond is routed through the unified orthogonal side-chain router using the backbone stroke color

#### Scenario: Hydrogen bond in Snake mode versus Flex mode
- **WHEN** a hydrogen bond is displayed in Snake mode
- **THEN** it is routed through the unified orthogonal side-chain router with a dashed stroke
- **WHEN** the same hydrogen bond is displayed in Flex mode
- **THEN** it is drawn as a straight dashed line

### Requirement: Same-row side-chain routing above the row
When two side-chain-connected monomers occupy the same Snake layout row, the editor SHALL draw the connection horizontally above that row, taking precedence over outer left and outer right routing.

#### Scenario: Two monomers in the same row
- **WHEN** two monomers on the same row are connected by a side-chain bond (including R1–R1 or R2–R2 between single-monomer chains on that row)
- **THEN** the bond leaves both monomers upward and connects horizontally above the row

#### Scenario: Same-row monomer dragged above its partner
- **WHEN** one monomer of a same-row side-chain bond is dragged higher than the other monomer
- **THEN** the horizontal segment stays above the higher monomer and both corners curve cleanly toward the connecting segments without backwards bends

### Requirement: Straight vertical versus detoured same-column routing
When two side-chain-connected monomers occupy the same column on different rows and do not qualify for outer left or outer right routing, the editor SHALL draw a straight vertical line if no monomer blocks the cells between them, and detour through an adjacent vertical corridor if any intervening cell is occupied.

#### Scenario: Unblocked same-column connection
- **WHEN** two monomers in the same column on adjacent rows (or separated only by empty cells) are connected by a non-outer side-chain bond
- **THEN** the bond is drawn as a straight vertical line between the two monomers

#### Scenario: Blocked same-column connection
- **WHEN** two monomers in the same column are separated by at least one occupied cell in between and do not qualify for outer left or outer right routing
- **THEN** the bond leaves the upper monomer downward, detours vertically through the adjacent inter-column corridor clear of the intervening monomer, and enters the lower monomer from above

### Requirement: Inter-row orthogonal routing between different rows
When two side-chain-connected monomers occupy different rows and different columns and do not qualify for outer left or outer right routing, the editor SHALL route the bond orthogonally from the upper monomer downward through free horizontal and vertical corridors to enter the lower monomer from above, preserving the true start and end monomers even when both belong to the same multi-monomer linker chain.

#### Scenario: Neighbor-row diagonal connection
- **WHEN** two monomers on adjacent rows and different columns are connected by a side-chain bond
- **THEN** the bond exits the upper monomer downward into the inter-row corridor, travels horizontally to the lower monomer's column, and enters the lower monomer from above

#### Scenario: Multi-row diagonal connection
- **WHEN** two monomers separated by one or more intervening rows are connected by a side-chain bond
- **THEN** the bond exits the upper monomer downward into the upper gap, turns horizontally into an inter-column corridor, travels vertically to the lower gap, turns horizontally to the lower monomer's column, and enters from above

#### Scenario: Both endpoints inside a multi-monomer linker chain
- **WHEN** a side-chain bond connects two monomers belonging to the same multi-monomer linker node
- **THEN** the start and end positions correspond to each monomer's own cell rather than swapping endpoints

### Requirement: Outer left routing for R1–R1 chain-start connections
When an R1–R1 side-chain bond connects the first monomers of two distinct chains positioned on different rows (including single-monomer chains), the editor SHALL route the bond on the left side outside all occupied columns spanned by the bond and any intervening rows.

#### Scenario: Same-column R1–R1 chain starts
- **WHEN** an R1–R1 bond connects the first monomers of two distinct chains aligned in the same column on different rows
- **THEN** the bond exits both monomers to the left and runs vertically along the outer-left corridor without crossing either chain

#### Scenario: Different-column R1–R1 chain starts with intervening wider rows
- **WHEN** an R1–R1 bond connects the first monomers of two distinct chains on different rows where the starts or an intervening row sit in different columns
- **THEN** the vertical outer-left segment is placed to the left of the leftmost occupied column across the start, end, and all intervening rows

#### Scenario: Non-R1–R1 bond between chain starts
- **WHEN** two chain-start monomers on different rows are connected via attachment points other than R1–R1 (such as R3–R3 or a hydrogen bond)
- **THEN** the bond uses standard interior routing rather than outer-left routing

### Requirement: Outer right routing for R2–R2 chain-end connections
When an R2–R2 side-chain bond connects the last monomers of two distinct chains positioned on different rows (including single-monomer chains), the editor SHALL route the bond on the right side outside all occupied columns spanned by the bond and any intervening rows.

#### Scenario: Equal-length chains linked via R2–R2
- **WHEN** an R2–R2 bond connects the last monomers of two equal-length distinct chains on different rows
- **THEN** the bond exits both monomers to the right and runs vertically along the outer-right corridor without crossing either chain

#### Scenario: Unequal-length chains linked via R2–R2
- **WHEN** an R2–R2 bond connects the last monomers of two distinct chains of different lengths (or spanning a longer intervening row)
- **THEN** the vertical outer-right segment is placed to the right of the rightmost occupied column across the start, end, and all intervening rows

#### Scenario: Non-R2–R2 bond between chain ends
- **WHEN** two chain-end monomers on different rows are connected via R2–R3 or a hydrogen bond
- **THEN** the bond uses standard interior routing rather than outer-right routing

### Requirement: Non-overlapping parallel corridor lanes
When multiple side-chain bonds share an overlapping span in any corridor (above-row, inter-row horizontal, inter-column vertical, outer-left, or outer-right), the editor SHALL assign them distinct parallel lanes spaced uniformly by 3 pixels with shorter spans placed on inner lanes and disjoint spans reusing inner lanes.

#### Scenario: Overlapping parallel bonds in an inter-row corridor
- **WHEN** two or more side-chain bonds share overlapping horizontal spans in the same inter-row gap
- **THEN** they share a consistent corridor baseline, receive distinct lanes separated by 3 pixels, and do not overlap one another

#### Scenario: Nested spans in an outer or interior corridor
- **WHEN** one bond's span along a corridor is strictly nested inside another bond's span
- **THEN** the shorter inner span is assigned a closer inner lane than the longer outer span so the two paths avoid unnecessary crossings

#### Scenario: Disjoint spans in the same corridor
- **WHEN** two bonds in the same corridor have non-overlapping spans
- **THEN** both bonds reuse the innermost available lane without inflating the corridor's lane count

### Requirement: Guaranteed valid rounded corners at rest and during drag or rotation
All orthogonal side-chain bonds SHALL derive every rounded corner from consecutive polyline segment directions with corner radius automatically clamped to half the shorter adjacent segment, eliminating backwards corners at rest, during any monomer drag, and during selection rotation.

#### Scenario: Lower monomer dragged above upper monomer
- **WHEN** a user drags the lower monomer of a side-chain bond above the upper monomer while keeping the static grid corridor
- **THEN** every rounded corner bends in the true direction of its adjacent segments with no backwards kink or self-overlapping stub

#### Scenario: Sideways monomer drag across a vertical corridor
- **WHEN** a user drags one monomer horizontally past the other monomer or past its vertical corridor
- **THEN** all horizontal-to-vertical and vertical-to-horizontal corners bend in the actual direction of travel

#### Scenario: Dragging a monomer on an outer-left or outer-right bond
- **WHEN** a user drags a monomer connected to an outer-left or outer-right bond beyond the static outer baseline
- **THEN** the dragged monomer's own outer bond adapts its outer vertical coordinate to stay outside its live endpoints without shifting untouched neighboring outer bonds

#### Scenario: Rotating selected monomers with side-chain bonds
- **WHEN** a user rotates a selection containing side-chain-connected monomers in Snake mode
- **THEN** the side-chain bond paths update cleanly without throwing an assertion error

### Requirement: Defensive lane clamping and on-demand dynamic row-height reservation
When a row gap's assigned lane count fits within the default Snake row spacing, the editor SHALL preserve default row heights; when a row gap's lane count exceeds default clearance, Snake layout SHALL expand that specific row gap on demand while the router defensively clamps lanes inside tight gaps so paths never invert or cross monomers.

#### Scenario: Normal density layout preserves default row heights
- **WHEN** Snake layout arranges chains whose inter-row side-chain lanes fit within default row clearance
- **THEN** row vertical spacing remains unchanged at the default plain, RNA, and duplex row steps

#### Scenario: Dense row gap expands on demand
- **WHEN** Snake layout arranges chains with more overlapping horizontal side-chain lanes in a row gap than default clearance accommodates
- **THEN** that row gap expands to fit all assigned lanes at 3-pixel spacing without crossing adjacent monomer rows, and undo/redo restores prior monomer positions atomically

#### Scenario: Dense RNA or antisense duplex row gap expands cleanly
- **WHEN** a row gap inside or below an RNA sense/antisense duplex expands to accommodate side-chain lanes
- **THEN** the sense and antisense backbone row-wrap lines dynamically clear the duplex and remain separated from each other and from monomer rows

#### Scenario: Tight corridor gap during drag or fixed column width
- **WHEN** multiple vertical lanes share a fixed-width column gap or a monomer drag compresses an inter-row gap below nominal lane width
- **THEN** the router defensively clamps lane positions inside the available clearance so no segment inverts or produces backwards corners

### Requirement: Attachment-point orientation aligned with rendered bond endpoints
In Snake mode, attachment points on monomers connected by side-chain bonds SHALL keep R1 oriented left and R2 oriented right (excluding RNA bases), and orient R3, R4, and higher attachment points—as well as all RNA base attachment points—to match the actual leaving direction of the routed bond's first or last segment.

#### Scenario: R3+ attachment point on an interior side-chain bond
- **WHEN** an R3 attachment point connects to a side-chain bond whose rendered path leaves upward (same-row) or downward (inter-row)
- **THEN** the attachment point indicator is oriented upward or downward to match the rendered leaving segment

#### Scenario: Attachment point on an outer-left or outer-right bond
- **WHEN** an attachment point connects to an outer-left or outer-right routed bond
- **THEN** the attachment point orientation matches the horizontal left or right leaving direction of the rendered polyline
