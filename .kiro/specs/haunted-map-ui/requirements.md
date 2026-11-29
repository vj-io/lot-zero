# Requirements — Haunted Map UI

## Introduction

The web experience: landing, the supply-chain map, the Doom Clock, export, scope meter, themes. Design and Presentation are 40% of the judging score; this spec carries them.

## Requirements

### UI-R1 Judge path
1. WHEN a visitor opens the site, THE system SHALL show one primary action, "Start the Séance", with no login.
2. WHEN that action is taken, THE system SHALL load the demo scenario with the contaminated lot preselected and the map visible.
3. THE landing page SHALL reach first contentful paint in under 3 seconds on a mid-range laptop.

### UI-R2 Map
1. THE system SHALL lay out locations in columns by tier, left to right: farm, cooler, processor, DC, store.
2. THE system SHALL group stores under their DC with an "affected / total" count, expandable.
3. WHEN a lot is selected, THE system SHALL mark every affected node and edge using colour, an icon and a text label.
4. WHEN a lot is selected, THE system SHALL animate the spread tier by tier; WHILE `prefers-reduced-motion` is set, THE system SHALL show the final state without animation.
5. THE system SHALL show each event's source format (X12, CSV, fax, chat) on its edge or in its detail panel.

### UI-R3 Table twin
1. THE system SHALL provide a sortable, keyboard-navigable table of affected lots and locations equivalent to the map.

### UI-R4 Doom Clock and export
1. WHEN the user starts an "FDA request", THE system SHALL count down from 24:00:00.
2. WHEN the export completes, THE system SHALL freeze the clock, show the measured elapsed time, and offer CSV, XLSX and JSON-LD downloads.
3. THE system SHALL display the row count and generation time returned by the API, not constants.

### UI-R5 Scope Shrink
1. WHEN a trace is displayed, THE system SHALL show lot-level versus SKU-level scope in pounds and stores, with the percentage reduction, from `/api/scope`.

### UI-R6 Themes
1. THE system SHALL offer a "Lights On" toggle that switches to a plain theme with identical layout, and SHALL remember the choice.
2. Both themes SHALL meet WCAG AA contrast.
3. Every themed label SHALL appear with its plain term.

### UI-R7 States
1. THE system SHALL show plain, specific messages for loading, empty, not-found and error states.
2. THE system SHALL provide a Reset demo control.
3. THE system SHALL show the demonstration disclaimer on the landing and export screens.

### UI-R8 Responsive and keyboard
1. THE system SHALL be usable at 375 px width (table view default on small screens).
2. All actions SHALL be reachable by keyboard with visible focus.
