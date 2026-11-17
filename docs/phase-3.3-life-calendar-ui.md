# Phase 3.3 — Life Calendar UI

Target branch: feature/v0.4-calendar-ui
Starting point: abb7bb420b3c9940686346e4a22d42d01a1b3ee6
Status: Planning baseline. No calendar UI implementation is included in this document.

## Product goal

Turn the existing calendar projection engine into a dependable, calm, fast and useful daily/weekly/monthly planning surface. It must make the user's real commitments and routines visible without inventing schedule data, duplicating records, or turning the calendar into a second task manager.

The calendar should feel native to Adaptive Life: local-first, privacy-preserving, accessible, responsive, visually quiet, theme-aware, and useful without AI, XP, notifications or cloud services. It is another view of the same underlying work—not a second place to maintain tasks. Today remains the simple action surface; Calendar adds a time-based perspective over those same records.

## Existing foundation (reuse; do not rebuild)

- src/features/calendar already exposes getCalendarRange and pure projections for tasks, habit-day states, weekly habit targets and personal-event occurrences.
- Task records are date-only. A task with a start date and/or due date projects as an all-day inclusive date span. Undated tasks are intentionally omitted.
- Habit schedules are historical/effective-date based. Daily and selected-weekday schedules project meaningful daily states; weekly-target habits are flexible goals, not fixed appointments.
- Personal events are stored independently. All-day spans are inclusive. Timed events store local date/time + IANA zone and authoritative ISO instants. Yearly recurrence is limited to all-day birthdays and anniversaries; leap-day recurrence resolves to February 28 in non-leap years.
- Dexie v7 and backup v7 already contain personal events. Do not add a database migration, a calendar table, or duplicate task/habit/event rows for this UI phase.
- Repository contracts expose personalEvents.create/get/list/listWithin/update/delete, and the calendar engine takes repository interfaces.
- App data is passed through AppData; routed screens should not import or call Dexie directly.
- Date-only keys are local calendar dates; never parse a YYYY-MM-DD value as a UTC instant and then display it as a local date.

## Recommended rendering approach

Use the official FullCalendar React v7 integration, pinned to the exact version selected at implementation time (currently @fullcalendar/react@7.1.4), with only the standard plugins needed for:
- Day grid: month view.
- Time grid: week and day views.
- List: agenda view.
- Interaction: date selection/clicks only in this phase. Do not enable drag/drop or resizing until source-specific update semantics are designed.

The React integration documents support for React 17–19 and an MIT license. v7 plugin entry points are subpaths of @fullcalendar/react (for example /daygrid, /timegrid, /list, /interaction); do not mix v6's separate @fullcalendar/* plugin packages with v7. The v7 integration lists temporal-polyfill as a peer dependency; install and use it only where required by the official API and timezone conversions. Avoid importing an entire alternative date library just for date labels.

Keep the calendar component and its CSS behind a lazy route so the main dashboard's initial bundle does not load calendar code. Use ALP theme tokens rather than shipping a separate visual theme that fights the existing dark/light themes.

Relevant references:
- https://fullcalendar.io/docs/react
- https://fullcalendar.io/docs/plugin-index
- https://fullcalendar.io/docs/upgrading-from-v6-js
- https://www.w3.org/WAI/ARIA/apg/patterns/grid/
- https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/
- https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat

## Navigation and route

- Add a dedicated /calendar route and lazy-load its page.
- Keep the existing primary navigation compact. Expose Calendar as a clear destination in the Plan navigation/sub-navigation and in relevant Plan page actions; ensure mobile users can reach it without relying on hover or hidden desktop-only controls.
- The page title/breadcrumb must identify Calendar.
- Keep browser back/forward navigation meaningful. Encode the current anchor date and selected view in URL search parameters (for example ?date=YYYY-MM-DD&view=dayGridMonth) so refresh, bookmarks and browser history restore the visible period. Validate values and fall back safely.

## Product interaction principle

Avoid parallel lists that make users choose where to look or maintain the same work twice. Focus is a lightweight marker on an existing task row, not a separate dashboard panel or separate task collection. A task marked for focus remains visible in the same Today task list and remains the same task record in Plan and Calendar. Do not impose an arbitrary count limit on focus markers.

## Calendar experience

### Toolbar
- Previous period, Next period, Today, a readable active-range title, and view switcher: Month, Week, Day, Agenda.
- Primary Add event action.
- Category filters for Tasks, Habits and Personal events. Defaults show all three. Filters must be independently toggleable, keyboard accessible, and accompanied by a useful empty state when everything is filtered out.
- Use the app's Monday-first planning convention (ISO weekdays) consistently in the UI and tests unless a deliberate locale preference is introduced later.

### Views
- Month: compact month grid, visually distinguish today and the selected date, show category-coded entries, handle dense days using an accessible more disclosure, and keep multi-day spans visually continuous.
- Week: seven-day time grid with a distinct all-day lane and a visible current-time indicator. Only timed personal events occupy time slots; tasks and habits remain in the all-day lane.
- Day: focused single-day time grid plus all-day entries. Make empty and busy days equally understandable.
- Agenda: chronological, scannable list for upcoming entries, grouped by day, with dates/times and category labels. This is the preferred initial view on narrow screens; users can still switch to the grid views.
- On narrow screens, controls wrap/stack cleanly, grids do not force page-wide horizontal overflow, and the selected day/agenda remains usable at 320–390px widths.

### Entry semantics and visual language
- Tasks: all-day spans, status and priority visible, clear Task identity. Clicking opens the existing task detail route. Never render a task as timed; the source model has no time-of-day.
- Fixed-schedule habits: one day entry with clear schedule state (completed, due today, missed in the past, future, rest/off-schedule/history). Use icon + text/accessible label as well as color; never equate an off-day with a missed habit.
- Weekly-target habits: do not render seven identical appointments that clutter each day. Show a compact per-week target/progress summary derived from weeklyHabitSummaries; optionally mark actual check-in dates. Make it clear these are flexible goals, not fixed appointments.
- Personal events: distinct styling for all-day and timed; display the user's local time in time-grid/agenda and retain the saved IANA zone in event details. Show recurring birthdays/anniversaries as projected occurrences without persisting copies.
- All category colors must use design tokens and maintain readable contrast in dark and light themes. Do not rely on color alone to distinguish types or states.
- Empty states must use real records only; never introduce fake demo events or sample counts.

## Event management

A calendar becomes useful when personal events can be managed from the calendar itself. Add a focused create/edit dialog (or responsive side panel) using the existing schemas and repository:
- Create and edit all-day and timed personal events.
- Fields: title, category, description, date or date range, all-day/timed mode, start/end time for timed events, location, color (optional), yearly recurrence only for all-day birthday/anniversary categories, and reminder offsets as stored metadata.
- Default timezone to Intl.DateTimeFormat().resolvedOptions().timeZone; store the IANA identifier and correct instants. Validate start/end instants against local wall times and test daylight-saving transitions. Reject nonexistent local times clearly; choose and document deterministic behavior for ambiguous fall-back times.
- Preserve inclusive date ranges in the stored model. Adapt them to FullCalendar's exclusive all-day end by adding one calendar day at the UI boundary only. Timed events use stored ISO instants.
- Event click opens a detail/edit surface. Delete requires explicit confirmation. Editing a recurring record must clearly state that it updates the stored recurring series; do not imply this occurrence only because the model does not support exceptions.
- Reminder offsets may be created/edited as metadata. Do not promise or request notification delivery; reminders are not implemented.
- Do not let FullCalendar drag/drop or resize mutate tasks/habits/events in this phase. Explicit forms are safer until every source type has well-defined update behavior.

## Architecture

- Keep projection logic in src/features/calendar pure and independently tested.
- Add a small adapter from CalendarEntry to FullCalendar event inputs. Unit-test inclusive-to-exclusive all-day conversion, event IDs, timed instant handling, category filtering, recurring occurrence identity, and weekly-target summary behavior.
- Extend AppData with a narrow calendar facade (range read + personal-event create/update/delete), implemented in App.tsx using existing repository interfaces. Calendar UI must not import repos or AppDB.
- The calendar page owns the visible range, selected view/date, category filters, loading/error state, current selection and form state. Ignore stale async range responses when the user navigates quickly; never flash entries from the previous range.
- Fetch only the currently visible date range from FullCalendar's range callback; convert its exclusive end to the engine's inclusive to value. Avoid loading the entire task/event/habit history.
- Do not persist UI projection rows. Do not add DB indexes or Dexie migrations unless profiling proves an existing query cannot support a real use case.
- Keep toolbar controls, custom side panels and dialog content accessible at keyboard, pointer and touch input.

## UX quality bar

- Keyboard-operable toolbar, filters, view switcher, event actions and date navigation.
- Visible focus, semantic headings and labels, live announcement of range changes, accessible names for abbreviated weekday headings, and clear focus return after closing dialogs.
- Test with reduced motion and dark/light theme tokens.
- Avoid hover-only actions; tap targets should be comfortable on mobile.
- Show true event times and timezone context. No invented duration, no fabricated reminders, no misleading all-day/timed conversions.
- Fast navigation: no loading flash from stale requests; loading state should preserve the calendar frame; error state should allow retry.

## Phase 3.3 scope boundary

In scope: /calendar page; month/week/day/agenda; category filters; day/entry selection; personal-event create/edit/delete; task detail navigation; habit status/weekly target visibility; responsive and accessible interaction; URL-restorable date/view; comprehensive tests.

Not in scope: cloud sync, Google/Outlook/ICS integrations, notifications/reminder delivery, invitations/shared calendars, resource booking, AI scheduling, drag-and-drop rescheduling, recurring-event exceptions, focus-session analytics, new academic records, or a second calendar/task/event database.

Potential later follow-ups should be separately planned: drag/drop with safe source mutations, recurring occurrence exceptions, Focus session timeline, external calendar import/sync, and notification delivery.

## Acceptance criteria

1. Existing calendar-engine unit tests continue to pass unchanged unless a proven bug is found and a regression test accompanies the fix.
2. Month/week/day/agenda render the correct visible date range and navigate previous/next/today correctly.
3. Switching view and reloading restores the date/view from the URL; invalid parameters recover gracefully.
4. Tasks with due-only, start-only, inclusive multi-day, reversed endpoints, completed status and inbox status render according to existing projection semantics; undated tasks never appear.
5. Habit states are correct across schedule changes, rest days, missed past days, future days, archived history, off-schedule check-ins and weekly targets.
6. All-day and timed personal events render correctly; multi-day spans and yearly occurrences appear on every intersecting visible range, without duplicate source records.
7. Creating, editing and deleting personal events validates and persists through repositories; a refresh shows the saved data.
8. Time-zone tests cover local display and at least one daylight-saving gap/fold case; no date shifts occur for date-only events.
9. Category filters work independently and have clear accessible states; no sample data appears.
10. Mobile viewport tests at 390px and 320px cover navigation, toolbar, filters, agenda and the month grid without document-level horizontal overflow.
11. Keyboard and accessibility tests cover event opening/closing, focus return, date navigation, labels and live range changes.
12. Typecheck, all unit tests, production build, and full Playwright suite pass. Run focused calendar tests before the full suite.
13. No task, habit, event or backup record is duplicated or rewritten; no DB schema/backup version changes occur in this phase.

## Suggested implementation sequence

1. Branch/architecture review and FullCalendar dependency spike; confirm v7 imports, CSS/theme integration, bundle split and test runner compatibility before building the whole screen.
2. Add calendar route, toolbar, URL date/view state, visible-range fetching and read-only Month/Week/Day/Agenda.
3. Add adapters, category filters, event rendering, weekly-target summary and day details.
4. Add personal-event create/edit/delete with timezone validation and recurrence messaging.
5. Finish responsive, keyboard and accessibility polish.
6. Add unit and E2E coverage, run all checks, inspect diff, commit and push. Do not merge into main or release v0.4 until the complete v0.4 roadmap is done.
