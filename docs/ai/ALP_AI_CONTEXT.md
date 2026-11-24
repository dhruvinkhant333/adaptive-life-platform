# ALP — Shared AI Working Context

**Snapshot:** 2026-11-24  
**Repository:** dhruvinkhant333/adaptive-life-platform  
**Product:** Adaptive Life Platform (ALP)

This is the concise operating brief for ChatGPT Projects, Antigravity, Codex and other repository-aware agents. It complements, but does not replace, the root AGENTS.md. When code and documentation disagree, inspect the current code and report the mismatch.

## Product mission

ALP is a local-first personal operating environment that helps a person organize and execute life, work, projects, habits, routines, focus and learning. It should connect planning to action without making the user manage a complicated productivity system.

The immediate direction is the **Daily Productivity Experience**: a calm, coherent loop from capture → choose/plan → execute → reflect → review. See the roadmap at docs/product/DAILY_PRODUCTIVITY_EXPERIENCE.md.

## Product principles

- **Calm and actionable:** surface the next useful decision or action; avoid noisy dashboards, duplicate summaries and excessive controls.
- **Refined minimalism:** preserve ALP's own identity, semantic theme tokens, readable hierarchy, accessibility and deliberate desktop/tablet/mobile behavior.
- **User agency:** no automatic task completion, unrequested auto-scheduling, shame-based streaks, missed-session debt queues or inferred concentration.
- **Truthful metrics:** planned time is not actual time; elapsed Focus time does not prove concentration or learning; distinguish user-confirmed facts from calculations and suggestions.
- **Local-first and privacy-conscious:** keep normal product operation local. Do not imply cloud sync, accounts, push notifications or full PWA support unless current code proves them.
- **Progressive disclosure:** keep the default Today workspace useful and uncluttered; expose advanced controls in their appropriate workspaces.
- **One source of truth:** combined views are projections of canonical records, not copies.

## Implemented product domains

Verify the current source before relying on this summary. The repository contains:

- Tasks, project relationships, Inbox capture, Today, Upcoming and Overdue planning.
- Habits with dated check-ins and effective-dated schedule history; optional routines reference habits rather than duplicating them.
- Timestamp-based Focus sessions with pause/resume/recovery and completed-session history.
- Unified Calendar projections for tasks, personal events, academic assessments and study blocks.
- Learn/academic workspace with subjects, syllabus topics, assessments, study planning, revision and workload calculations.
- Customizable dashboard widgets and personal layouts.

The app stores data in browser IndexedDB using Dexie. It has repository interfaces, Zod schemas, Zustand task state, React/TypeScript/Vite, Vitest and Playwright. There is no backend/account/cloud sync in the documented product baseline.

## Architecture invariants

1. Zod schemas define validated domain records. Keep React components out of Dexie tables.
2. Route UI through AppData, stores/hooks and repository interfaces.
3. Preserve canonical task, project, habit, schedule/log, routine, Focus, event, assessment, study-block and note records. Do not create shadow records to support widgets.
4. Calendar and dashboard aggregates are projections.
5. Preserve timestamps and existing Focus recovery semantics.
6. Treat schema/index/migration/backup changes as high-risk. Prefer no migration; when necessary, document compatibility and test it.
7. Do not add production dependencies or a new state/persistence framework without explaining alternatives and obtaining product-owner approval.
8. Respect saved themes, accent, layout and accessibility preferences.
9. No mock data in real product screens.

## Important source map

- AGENTS.md: repository-wide coding, product, Git and safety rules.
- docs/ARCHITECTURE.md: layers, canonical domain and data boundaries.
- docs/ENGINEERING_STANDARDS.md: implementation, performance and testing.
- docs/DESIGN_SYSTEM.md: visual language and responsive/accessibility rules.
- docs/KNOWN_LIMITATIONS.md: documented capability boundaries.
- src/app/App.tsx and src/app/types.ts: orchestration and AppData contract.
- src/data/schemas/ and src/data/repositories/: domain validation and persistence.
- src/stores/taskStore.ts: task state.
- src/modules/dashboard/AdaptiveDashboard.tsx: Today and widget canvas.
- src/modules/WorkspacePages.tsx: Focus and Habits.
- src/features/calendar/: Calendar projection and UI.
- src/modules/learn/: academic learning and study planning.
- src/themes/tokens.css: shared theme tokens.
- src/tests/ and tests/e2e/: unit and browser regression coverage.

## Current delivery context — integrated baseline

**Snapshot:** 2026-11-24. The initial CI, dashboard-editing, Focus-bridge and shared-agent-context stack is now merged into `main`.

- **PR #21 — CI foundation:** parallel lint, typecheck, unit tests and build; four desktop/mobile Playwright shards; production-preview browser testing; fast local verification; Dependabot grouping. Merged as `581f0a69b1fe145f58fed6d0f1394ee750b6f1f4`.
- **PR #23 — shared AI context:** this briefing, the Daily Productivity Experience roadmap, ChatGPT Project instructions/setup, Antigravity workspace rules and skills, plus the guarded global-instructions installer. Merged as `ca16ef827ad7118b05ffa310808a5775310c64e2`.
- **PR #22 — Focus bridge:** Today task → linked Focus session → optional self-reported review → explicit task-completion action. Merged as `4e6b314684e5a2719f0d4cc4f47a1ad10ac5e278`.
- **PR #20 — Dashboard Experience v2 Phase 1A:** editing toolbar, layout history, undo/redo, persistence rollback, and a serialized transaction queue so rapid edits build on the latest saved layout. Merged as `0f377cc66185727286b16856e071d97e748ce5c7`.

The dashboard concurrency follow-up added regression coverage and passed CI run #60, including all four desktop/mobile browser shards and aggregate verification. Main-branch CI for the integrated stack must still be checked after each later merge; refresh the live GitHub Actions state rather than treating an older run as proof for a newer commit.

All four PRs are closed and merged. Do not recreate these features in a new branch without inspecting the current main implementation first.

## Preferred delivery loop

1. Read root AGENTS.md and this context. For product work, also read the Daily Productivity Experience roadmap.
2. Take one concise Git/worktree snapshot. Do not repeat broad inspections without a concrete reason.
3. Inspect only the relevant feature, tests, schema and repository contracts.
4. State the user outcome, smallest safe scope, files likely to change, data risks and verification plan.
5. Use one primary writer per worktree. Keep independent review read-only.
6. Implement in small, reviewable steps. Do not mix unrelated work.
7. Run focused tests first. Use npm run check:fast only when that script exists on the current branch; otherwise use scripts present in package.json. Run relevant desktop/mobile Playwright coverage for UI changes, then broader required checks/CI.
8. Report exact commands and results. Do not claim browser/visual inspection unless it actually happened.
9. Keep changes on an isolated branch. Never reset, clean, overwrite user work or touch user data. Never merge/release without explicit product-owner approval.

## Product-owner relationship

Leo is the product owner. He decides product direction, priority, acceptance, schema/dependency trade-offs and release/merge approval. Agents should make useful progress without repeatedly asking already-answered questions, but must not silently make high-impact product or destructive decisions.

## Speed and collaboration expectations

The user's previous frustration was repeated, lengthy Git inspection and slow serial verification. Avoid process theater:

- One preflight snapshot; do not re-run the same status/log/tree checks unless a branch/working-tree state changed.
- Prefer targeted search over a repository-wide audit.
- Reuse existing tools and test scripts; do not install extra tooling just to appear thorough.
- Run independent read-only investigations in parallel where safe.
- Do not have two agents edit the same worktree or files concurrently.
- Give short progress updates during long tasks, then a concise evidence-based result.
