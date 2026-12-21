# Outcometrik admin dashboard: responsive UX review

**Review date:** 20 December 2026
**Surface:** Responsive web admin dashboard, with emphasis on phone-width use
**Audience:** Institution administrators managing people, permissions, and academic records
**Review scope:** Navigation, overview, people table, catalog creation and record lists
**Method:** Source and component review. A browser surface was unavailable during this pass, so visual findings are not claimed as screenshot-verified.

## Summary

The dashboard has a clear domain model and useful capabilities: institution switching, role-specific people pages, scoped access management, catalog subpages, audit history, search, pagination, and create dialogs. The main UX cost is the distance between those capabilities and the admin’s next task. The overview repeats much of the sidebar, the mobile header gives no page context, table actions can sit beyond the phone viewport, and some catalog flows require copying account IDs between screens.

This pass simplifies the overview and gives the mobile admin header a current-page label. The remaining recommendations below are prioritized by their effect on task completion.

## Findings and recommendations

| Priority                              | Finding                                                                                                                                                                                                       | Effect on admins                                                                                                                               | Recommendation                                                                                                                                                                                                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **P1 — Navigation**                   | At phone widths, the admin header shows a menu icon and brand mark, while the current page is only visible after opening the drawer. The admin workspace switcher already appears inside that drawer.         | Admins can lose their place after following a deep catalog link, especially when the page body starts below the sticky header.                 | Show the current route title in the mobile header and keep the drawer as the one place for the full navigation and workspace switcher. **Applied in this pass.**                                                                                                                     |
| **P1 — Choice overload**              | The overview repeats many links already present in the sidebar. The catalog section lists eight record types, and four quick actions compete for the same header space.                                       | Users scan duplicate navigation instead of choosing a next action. The overview becomes long on mobile.                                        | Keep the overview to a few common destinations and counts. Keep one prominent “Create account” action and move secondary actions under “More actions.” **Applied in this pass.**                                                                                                     |
| **P1 — Mobile tables**                | People and catalog records use horizontally scrollable tables. On a phone, the rightmost management actions can be off-screen; the source does not provide a visible cue that the table scrolls horizontally. | Users may miss row actions or assume fields are absent. Horizontal panning is also harder for keyboard and screen magnifier users to discover. | Reflow people rows into compact records on small screens, keeping name, role/scope, status, and “Manage” visible. For catalog tables, prioritize the identifier and name, with a row detail view for secondary columns. Keep desktop tables unchanged.                               |
| **P1 — Cross-screen record creation** | Membership, enrollment, and instructor-assignment forms ask for an account ID. The UI tells admins to copy it from the account-creation response.                                                             | Admins must leave the task, copy an identifier, return, and avoid selecting the wrong person. This increases errors in high-volume setup.      | Replace raw ID entry with a searchable person picker. Show name, email, and account ID in the option. Reuse the same picker for membership, enrollment, and instructor assignment. If the API only accepts IDs, keep the ID as the submitted value while presenting names in the UI. |
| **P2 — Search and recovery**          | Search and pagination exist, but the source does not show a reset-all control or persistence of table state in the URL.                                                                                       | A filtered result can be hard to share, revisit, or recover from after navigating away.                                                        | Add a clear-filters action when filters are active. Keep search/filter/page in URL search params for record tables so admins can share and restore the current view.                                                                                                                 |
| **P2 — Navigation density**           | The admin sidebar contains nested groups under Catalog and User access. This preserves the hierarchy but can require multiple expansions on a phone.                                                          | Frequent destinations take extra taps; expanded state must be rediscovered on return.                                                          | Preserve the group hierarchy, auto-expand the active ancestors, and test that the active destination remains visible in the mobile drawer. Add a small “Recent” section only if analytics show repeated deep navigation.                                                             |
| **P2 — Feedback and accessibility**   | The shell provides a skip link and focus styles, but source review cannot verify focus order, contrast, touch spacing, or dialog focus restoration in a rendered phone layout.                                | Code-level semantics may still produce obscured focus, clipped controls, or hard-to-tap actions at narrow widths.                              | Run keyboard-only and screen-reader passes at 320px and 390px, then check 200% zoom and dark mode. Confirm that drawer close returns focus to the menu button and that every icon-only control has a name.                                                                           |

## Proposed layout

### Phone (320–430 CSS px)

```text
┌──────────────────────────────────────┐
│ [≡]  Courses                         │  Sticky bar: menu + current location
├──────────────────────────────────────┤
│ Institution name                     │
│ Courses                              │
│ Find and manage course records       │
│                                      │
│ [Create account] [More actions]      │
│ [Search courses…              ]      │
│ [Filter]                    [Add]    │  Primary task controls
│                                      │
│ Course code · Course title           │
│ Credits / ECTS · Active              │  Compact record
│                                      │
│ Course code · Course title           │
│ Credits / ECTS · Active      [⋯]     │
│                                      │
│ Showing 1–25 of 196     [Prev] [Next]│
└──────────────────────────────────────┘
```

Use the drawer for the full nested navigation and institution switcher. Keep visible labels on high-frequency actions. Reflow the people table into compact rows; show “Manage” without horizontal scrolling. For catalog entities with many columns, show the identifier and display name in the row and open remaining fields in an accessible detail surface.

### Desktop (≥ 1024 CSS px)

```text
┌──────────────────┬───────────────────────────────────────────────────┐
│ Institution      │ Courses                                  [Add]    │
│                  │ Search…       Filter                    196 rows │
│ Overview         │                                                   │
│ Catalog          │ Code       Course                 Credits Status  │
│  Departments     │ CSE-101    Introduction to CSE    4       Active  │
│  Programs        │ …                                                 │
│   Memberships    │ …                                                 │
│  Courses         │                                                   │
│   Offerings      │                         1–25 of 196   [Prev] [Next]│
│   Enrollments    │                                                   │
│ User access      │                                                   │
│ Security         │                                                   │
└──────────────────┴───────────────────────────────────────────────────┘
```

Keep the current sidebar, table behavior, and route hierarchy. The content area should own one visible page title, one clear primary action, and one compact search/filter row.

## Interaction recommendations

1. **Create person → assign access:** save the account, show a clear success message, then offer “Manage access” for the newly created person so the admin can continue without re-searching.
2. **Create dependent catalog record:** use searchable selectors for department, program, course, term, offering, and person. Display readable labels while preserving stable IDs for the API.
3. **Search/filter:** reset pagination when criteria change, show active filter count, provide a one-action clear state, and announce result count changes to assistive technology.
4. **Bulk selection:** make the selected count and available actions explicit. Clarify whether selection spans the current page or all matching results before adding any bulk destructive action.
5. **Mutation feedback:** keep success feedback brief and non-blocking. Keep errors beside the form or affected table and preserve entered values so a retry does not require re-entry.

## Action plan

### Completed in this pass

- Replaced the mobile admin brand-only header with the current page title and a larger navigation target.
- Reduced overview navigation to common destinations and moved secondary overview actions behind “More actions.”
- Grouped the admin routes under Catalog, User access, and Security, with Overview as a standalone link. Program courses and memberships sit under Programs; offerings and enrollments sit under Courses.

### Next implementation slice

1. Add responsive people-row presentation and test it at 320px, 390px, and 768px.
2. Add accessible searchable entity/person selectors for membership, enrollment, and instructor-assignment flows. Confirm API payload requirements before changing forms.
3. Add clear-filter behavior and URL-backed search, filters, sort, and pagination to catalog tables.
4. Run manual keyboard, screen reader, zoom, dark-mode, and realistic long-content checks in a browser.

## Validation and limits

- Confirmed from source: admin route hierarchy, mobile drawer breakpoint, current page-label behavior before this pass, table overflow wrapper, account-ID helper copy, success/error states, and existing skip-link support.
- Not verified visually: rendered layout, contrast ratios, focus restoration, screen-reader announcements, touch-target spacing across the full app, and behavior under real data at narrow widths. The browser access host was unavailable during this review.
- The native product is a responsive web app; this report reviews its phone-width experience, not an iOS or Android native app.
- The requested `design-system-builder` skill was not installed in the available skill directories. Existing Outcometrik tokens and UI components were used instead.
