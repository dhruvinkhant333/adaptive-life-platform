# Changelog

## 0.4.0 (in development)

- Added validated effective-dated habit schedules for daily, selected ISO weekdays, and weekly targets, with a Dexie v6 migration that preserves legacy habits and dated check-ins.
- Added habit lifecycle and historical check-in repository operations, plus optional flexible and ordered routines referencing shared habits.
- Added habit management for scheduled check-ins, metadata and schedule editing, future schedule previews, archive/restore, and schedule-aware weekly progress.
- Advanced local backup export to v6 with schedule and routine records while retaining v1-v5 import compatibility.
- Added the personal events data foundation with validated all-day/timed records, yearly birthday and anniversary occurrences, Dexie v7 storage, and v7 backups that continue importing v1-v6.

## 0.3.0

- Added explicit Inbox capture and planned-task organization without coupling planning state to task completion, project assignment or dates.
- Added date-based Today, Upcoming and Overdue planning, a seven-day agenda, combined task filters and sorting, and task/project search destinations.
- Added independent, persistent Show completed preferences for each planning view and project, retaining the legacy preference as a fallback and exporting backup v5 with v1-v4 import compatibility.

## 0.2.1

- Corrected task due-date validation and separated daily planned progress from overdue and undated tasks.
- Added versioned, validated local JSON backup export/import with preview, duplicate/reference handling and active focus-session conflict reporting.
- Added optional task links to focus sessions and a Dexie v1-to-v2 migration.
- Improved search destinations for configured widgets and settings sections.
- Lazy-loaded routed screens and added desktop/mobile Chromium browser journeys.
- Expanded domain and repository reliability tests and updated project documentation.

## 0.2.0

- Established the modular React, TypeScript, Vite, Zustand and Dexie application foundation.
- Added responsive navigation, dashboard customization, experience presets, local tasks and habits, focus timer, global search, Quick Add, Discover and settings.
