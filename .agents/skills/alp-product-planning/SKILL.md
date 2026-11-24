---
name: alp-product-planning
description: Turns ALP product ideas into evidence-based user journeys, bounded roadmap slices, acceptance criteria and implementation plans aligned with the Daily Productivity Experience.
---

# ALP Product Planning

Use this skill for ALP product discovery, feature prioritization, UX proposals, roadmap planning and requirements drafting.

## Required sources

Read:
- AGENTS.md
- docs/ai/ALP_AI_CONTEXT.md
- docs/product/DAILY_PRODUCTIVITY_EXPERIENCE.md
- Relevant current implementation and tests
- Relevant design/architecture/engineering documents

Check active PRs before proposing new work so in-flight features are not duplicated.

## Method

1. Start with the user problem and current workflow, not a new widget or screen.
2. Trace the existing flow through canonical domain records, app operations, repositories and UI projections.
3. Identify friction with evidence from code, tests, user-provided screenshots or observed browser behavior. Label assumptions.
4. Prefer extending existing surfaces and progressive disclosure over dashboard bloat.
5. Preserve user agency: no automatic completion/scheduling/rescheduling, punitive streaks, missed-work debt, concentration inference or opaque scores.
6. Separate distinct domain concepts even when they appear in a combined view (task, habit, event, assessment, study block, Focus session).
7. Propose incremental slices with user journey, acceptance criteria, edge cases, data impact, accessibility/mobile needs and test plan.
8. Identify dependencies and sequencing. Stabilize open PRs before building on code that is not yet merged.
9. Keep schema changes and production dependencies exceptional; explain alternatives and migration/backup risks.

## Output format

- User problem and desired outcome.
- Existing behavior and evidence.
- Recommended smallest valuable slice.
- Acceptance criteria / non-goals.
- Affected source areas and domain records.
- Risk / compatibility assessment.
- Focused tests and verification gate.
- Deferred work.

A roadmap is a proposal until the product owner accepts the scope. A feature is not "implemented" until current code and tests prove it.
