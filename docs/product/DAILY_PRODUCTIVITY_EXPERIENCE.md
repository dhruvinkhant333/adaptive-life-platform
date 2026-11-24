# ALP Daily Productivity Experience

**Status:** Product direction authorized for planning and incremental delivery  
**Owner:** Leo  
**Created:** 2026-11-24  
**Scope:** Daily execution, task flow, Focus, planning/Calendar and review

## 1. Product outcome

Make ALP feel like one coherent daily execution environment rather than a collection of separate productivity modules.

The core loop is:

**Capture → Choose → Plan → Execute → Reflect → Review**

The user should be able to capture an intention, decide when it matters, start the work with useful context, close the loop deliberately and understand progress without being judged by the application.

This roadmap extends existing ALP capabilities. It is not permission to replace the architecture or redesign every module at once.

## 2. Experience principles

1. **Today is the execution surface.** It answers: What matters today? What is next? What can I start now?
2. **Planning stays user-directed.** ALP may suggest and explain, but the user chooses dates, priorities, rescheduling and completion.
3. **Every view uses canonical records.** Inbox, task lists, projects, Calendar, Focus and reviews must not maintain duplicate versions of the same work.
4. **Focus is an execution aid, not surveillance.** Store timer facts and optional self-reported reflection. Never infer attention, mastery or effort from elapsed time.
5. **The product is calm.** No missed-task debt treadmill, punitive streaks, alarmist overload labels or unrequested notifications.
6. **The default dashboard stays lean.** Add or retain a widget only when it enables a distinct user decision or action.
7. **Desktop and mobile are first-class.** The mobile design must be intentional, accessible and usable at narrow widths.
8. **Local-first remains truthful.** Do not imply cloud sync, accounts, background notifications or installable PWA capability that is not implemented.

## 3. Delivery order and dependencies

### Gate 0 — Stabilize the initial delivery stack

<badge>Complete on 2026-11-24</badge>

The initial foundation has been merged into `main`:

| PR | Scope | Merged commit |
|---|---|---|
| #21 | Parallel CI and faster developer feedback | `581f0a69` |
| #23 | Shared ChatGPT/Antigravity context and roadmap | `ca16ef82` |
| #22 | Task-linked Focus bridge and self-reported review | `4e6b3146` |
| #20 | Dashboard editor, undo/redo and serialized layout transactions | `0f377cc6` |

The dependency foundation (#21) was merged first. Shared context (#23), Focus (#22), and Dashboard (#20) were then integrated with merge commits that preserve the original stacked-branch ancestry. Dashboard concurrency regression tests passed on PR CI run #60, including desktop/mobile browser shards.

**Exit criteria:** the four PRs are merged and the merged `main` branch is undergoing its own post-merge CI verification. Always refresh the latest main-branch CI result before declaring a later commit verified.

### Slice 1 — Today execution clarity

**Goal:** Make the current Today surface the obvious place to choose and start work.

Work:
- Audit the current Today layout at desktop, tablet and narrow mobile widths.
- Define one clear hierarchy for today's tasks, scheduled study blocks, habits and relevant events.
- Remove duplicated summaries or redundant controls; do not hide useful records merely to make tests easier.
- Preserve quick capture and the existing Daily Plan rather than creating another parallel task surface.
- Make primary actions visually clear and secondary controls progressively disclosed.
- Ensure the Today view reflects the selected date correctly and retains context when navigating away and back.

Acceptance:
- A user can identify the day's work and next useful action without scanning multiple competing panels.
- One canonical record is shown consistently across the daily view, project view and Calendar.
- Task completion, habit check-in and Focus launch remain distinct actions with distinct labels.
- No horizontal overflow or clipped critical action at 360/375px, tablet and desktop.
- Both light and dark themes and font scaling remain usable.

### Slice 2 — Complete task execution loop

**Goal:** Make the transition from task intention to completed work coherent.

Flow:
1. Capture into Inbox or directly into a planned date.
2. Organize by project, priority and date using the existing task model.
3. Surface planned tasks in Today, Upcoming and Calendar projections.
4. Launch a task-linked Focus session.
5. Let the user pause, resume or finish; preserve timestamp recovery.
6. Offer an optional self-report and explicit completion/reopen action.
7. Keep the resulting task and session history reviewable.

Acceptance:
- No second task or focus record is created by the bridge.
- User confirmation is required to mark tasks complete.
- Timer duration and self-reported concentration remain separate facts.
- Failed persistence is surfaced; UI state and stored state do not silently diverge.
- Reloading does not lose active-session timing or task links.

The Focus Bridge in PR #22 is the current first implementation; extend it only after reviewing the merged behavior and gaps.

### Slice 3 — Planning and Calendar continuity

**Goal:** Make plans easy to understand and revise without taking control away from the user.

Work:
- Make the relationship between Inbox, planned tasks, Today, Upcoming and Calendar predictable.
- Improve selected-day workload/context presentation using factual values.
- Make rescheduling explicit and recoverable; do not silently move tasks or blocks.
- Preserve timed, all-day and date-only scheduling semantics.
- Keep academic study blocks, personal events, habits and tasks distinct even when shown together.

Acceptance:
- A date change updates the correct canonical entity and is reflected in all projections.
- Planned time and actual focus time are shown separately.
- No automatic placement or rescheduling without an explicit user action.
- Date/time-zone edge cases retain existing validation behavior.

### Slice 4 — Daily closeout and weekly review

**Goal:** Help users understand what happened and decide what to do next.

Work:
- Add a calm end-of-day review using existing completed tasks, habit logs, focus sessions and study-block actuals.
- Add a weekly view of completed work, habit consistency, focus time and upcoming commitments.
- Clearly label source and time window for each metric.
- Keep review optional and user-controlled; make it easy to dismiss or revisit.
- Do not create a single opaque productivity score or infer quality of concentration.

Acceptance:
- Every displayed metric is traceable to a canonical source and explicit time window.
- Incomplete work is shown neutrally and can be rescheduled by the user.
- No fabricated metrics, guilt language, punitive streak logic or automatic task completion.
- Review works with empty and larger histories without blocking the main workspace.

### Slice 5 — Personalization and polish

**Goal:** Let users shape the workspace without degrading the default experience.

Work:
- Refine existing presets and widget customization only where user decisions support it.
- Keep custom layouts isolated per preset and preserve Undo/Redo reliability.
- Improve keyboard navigation, focus indicators, screen-reader names, touch targets and reduced-motion behavior.
- Optimize measured bottlenecks rather than adding speculative memoization, caches, workers or dependencies.

Acceptance:
- Preferences and user layouts survive reload and upgrade.
- Customization never corrupts canonical tasks or other domain records.
- No default preset becomes noisy or action-poor.

## 4. Non-goals unless explicitly approved

- Replacing React, Zustand, Dexie, Zod, routing or styling architecture.
- Adding a backend, account system, cloud sync, social layer or AI service.
- Creating a universal productivity score or behavioral surveillance.
- Auto-scheduling, silently rescheduling or auto-completing work.
- Introducing a new Dexie schema version simply to simplify the UI.
- Adding dashboard widgets that repeat existing information.
- A broad visual redesign unrelated to a tested user problem.

## 5. Engineering approach

- Start each slice with targeted codebase reading, user journey and acceptance criteria.
- Reuse existing AppData, repository, store and projection boundaries.
- Keep pure derivations deterministic and independently testable.
- Add unit tests for calculations, repository tests for persistence, and Playwright tests for real user journeys.
- Test desktop and mobile for changes to daily navigation, task rows, Focus, drawers and Calendar.
- Maintain local-first operation and backup compatibility.
- Require a focused diff and explicit CI evidence before calling a slice complete.

## 6. Suggested first implementation after Gate 0

Run a **Today execution audit** before changing UI:
- Map the current Today page's major sections and actions.
- Trace one task from capture through planning, Focus and completion.
- Trace one study block and one habit separately to verify distinct domain semantics.
- Record duplicate information, unclear action hierarchy, navigation loss and mobile friction.
- Turn only confirmed issues into Slice 1 acceptance criteria and a small implementation PR.

This audit should be targeted, not a full repository re-analysis.
