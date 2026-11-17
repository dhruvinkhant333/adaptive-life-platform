# ALP Repository Instructions

These instructions apply to the entire Adaptive Life Platform (ALP) repository. Follow them before changing code.

## 1. Product identity and goal

- ALP means **Adaptive Life Platform**. It is our independent product with its own brand, visual identity, terminology and roadmap.
- Timeyfi is a visual and interaction reference only. Do not use its name, logo, proprietary assets or branding in ALP.
- The default ALP experience should remain calm, approachable and easy to use: clear navigation, a useful daily workspace, compact Calendar, visible Focus and progressive disclosure of advanced features.
- Preserve the larger ALP direction (tasks, projects, habits, routines, focus, academics, goals, progress and optional extensions) without putting every capability on the default dashboard.
- The product owner makes product and UX decisions. Do not invent scope or start a broad redesign when asked to implement a bounded task.

## 2. Current technical foundation

The supplied source snapshot is a React + TypeScript + Vite application using:

- React and React Router for UI and navigation.
- Zustand for shared task state.
- Dexie / IndexedDB for local persistence.
- Zod for domain and input validation.
- Repository interfaces and Dexie implementations for data access.
- FullCalendar for Calendar presentation.
- Vitest for unit tests and Playwright for browser tests.

Important areas (verify current files before relying on this map):

- `src/app/App.tsx`: application data loading, state and application operations.
- `src/app/types.ts`: the `AppData` contract exposed to screens.
- `src/app/providers/services.ts`: database, repositories and store wiring.
- `src/app/layouts/AppShell.tsx`: shell, navigation and route composition.
- `src/data/schemas/`: Zod schemas and domain types.
- `src/data/db.ts`: Dexie stores, indexes and schema migrations.
- `src/data/repositories/`: persistence contracts and implementations.
- `src/stores/taskStore.ts`: shared Zustand task state.
- `src/modules/dashboard/`: Today dashboard and widgets.
- `src/modules/WorkspacePages.tsx`: Habits and Focus pages.
- `src/features/calendar/`: Calendar projections and UI.
- `src/themes/tokens.css`: design tokens and shared styling.
- `src/tests/` and `tests/e2e/`: unit and browser tests.

## 3. Architecture and data-integrity rules

- Treat persisted domain records as the source of truth. Dashboard, Today and Calendar displays should be projections of the same records, not separately maintained copies.
- Do not create duplicate task, habit, event or focus records to support a new widget or screen.
- UI components must use the existing `AppData` / application operations and repository layer. Do not access Dexie tables directly from React components.
- Keep validation in the existing Zod schema/domain boundary. Do not silently bypass validation.
- Keep writes and related multi-record changes inside the appropriate repository transaction.
- Tasks, projects, habits, habit schedules, habit logs, routines, focus sessions and personal events are distinct concepts. Do not merge their domain models merely to make a combined daily view.
- Habit check-ins are dated records. Preserve the effective-dated schedule history and existing unique habit/date behaviour.
- Focus recovery is timestamp-based. Preserve persisted start, pause and completion information; do not replace it with a timer that only exists in component memory.
- Calendar entries are projections. Do not treat a projected Calendar item as a new persisted record.
- Do not add or change IndexedDB tables, indexes, schema versions, migration behaviour or backup formats without explaining the need, compatibility impact and tests first. Prefer no schema change when the task can be solved in the current architecture.
- Do not introduce a second state-management, routing, styling or persistence framework.
- Do not add a production dependency without explaining why the current stack cannot reasonably solve the problem and obtaining product-owner approval.
- Never use mock/demo data as a substitute for real application data in production screens. Test fixtures and clearly labelled prototypes are acceptable.

## 4. UI and design rules

- Build an original ALP interface. Use the approved reference for layout simplicity and interaction patterns, not for brand identity or copied assets.
- Keep the main workspace action-oriented. Prioritize what matters today, what is next, the selected date's workload and starting Focus.
- Tasks and habit check-ins may appear together in a daily execution view, but their types, actions, schedules and persistence must remain distinct and visible to the user.
- Put advanced controls behind compact menus, expandable sections or dedicated workspaces. Do not permanently expose large filter panels or duplicate summary cards.
- Every dashboard widget must have a clear user decision or action it supports. Avoid repeating counts already shown elsewhere.
- Reuse existing spacing, typography, semantic colours and component conventions where possible. Update tokens rather than scattering arbitrary one-off values.
- Respect existing appearance preferences. Do not overwrite a user's saved theme, accent, layout or other preferences during an upgrade unless the user explicitly requests a migration.
- Keep controls keyboard accessible and give repeated inputs and links unique, meaningful accessible names. Do not solve Playwright ambiguity by weakening accessibility semantics.
- Check desktop, tablet and mobile layouts. Do not make mobile a squeezed desktop layout.

## 5. Git and workspace safety

Before doing anything, inspect:

```bash
git status --short --branch
git worktree list
```

- Work only in the explicitly selected branch/worktree. Confirm `pwd`, branch name and worktree path before editing.
- Never assume changes in another worktree are present in the current one. Git worktrees have separate working directories and working-tree changes; a new worktree created at `HEAD` does not inherit uncommitted changes from another worktree.
- Do not overwrite, discard, reset, clean, stash, rebase, cherry-pick, merge or apply patches over existing user changes without first inspecting and explaining the impact.
- Do not run `git reset --hard`, `git clean`, destructive database commands or commands that delete user data.
- Do not `git add`, commit, push, merge or open a pull request unless the user explicitly asks.
- Do not modify `.env` files, secrets, user data or local IndexedDB data.
- Keep changes focused. Report every changed file and why it changed.

## 6. Standard verification commands

Use the scripts that actually exist in `package.json`. In this snapshot:

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
```

For targeted checks, use the relevant existing test file, for example:

```bash
npx vitest run src/tests/search.test.ts
npx vitest run src/tests/calendar.test.ts src/tests/calendar-adapter.test.ts
npx playwright test tests/e2e/workspace.spec.ts
npx playwright test tests/e2e/calendar.spec.ts
```

- Run focused tests during implementation, then run the full relevant suite before declaring a task complete.
- For UI changes, include browser verification at desktop and mobile breakpoints where relevant.
- If a command cannot run, state the exact reason. Never claim a test, build, visual review or browser check passed unless it actually ran and passed.
- Do not delete, skip or weaken tests just to get a green result. If expected behaviour intentionally changes, update the assertion to the agreed behaviour and add coverage for the new behaviour.

## 7. Known verification state from the user's 2026-11-08 run

This is a captured starting point, not a permanent accepted baseline. Re-run checks before relying on it.

- `npm ci`: completed; npm reported 0 vulnerabilities in that install.
- `npm run typecheck`: passed (the next command ran).
- `npm run build`: passed.
- `npm test`: 115 passed, 1 failed. `src/tests/search.test.ts` expected the old desktop navigation paths but the current navigation also included `/plan/calendar`. Determine whether the new Calendar navigation is intentional; if it is, update the test to the agreed navigation contract. Do not blindly remove the Calendar entry or blindly change the test.
- `npm run test:e2e`: 38 of 50 browser runs passed and 12 failed. These represent six scenarios failing in both Chromium projects. Reported failure patterns included:
  - `getByLabel('Task title')` matching both the new inline capture field (`New task title`) and the Quick Add dialog field (`Task title`). Check accessible naming and test locator intent; keep names clear and unique.
  - A task appearing in both the Up Next region and daily task list, causing a non-exact link locator to match two legitimate links. Decide whether this duplication is desirable UI; if both links remain, make test queries scoped or exact rather than hiding useful functionality.
  - The failures include task creation, focus marker setup, task details, Inbox-to-Plan flow, Upcoming rescheduling and completed-task preferences. Re-run and inspect traces after addressing the underlying ambiguity.
- Do not treat these failures as harmless. Fix the product or test contract deliberately and demonstrate the result.

## 8. Agent collaboration protocol

- **Product owner (Leo):** decides product direction, priorities, acceptance criteria and whether to merge/release.
- **Planning/research assistant:** turns agreed ideas into a bounded specification, identifies affected modules and proposes tests; it does not assume permission to change the repository.
- **Primary coding agent (one writer per worktree):** implements the approved task, runs checks and reports the diff.
- **Independent reviewer (read-only by default):** checks architecture, data integrity, accessibility, responsive behaviour, tests and regressions. It must not edit the same worktree while the primary agent is writing.
- **CI:** provides repeatable verification after code is pushed or a pull request is opened.
- **Cloud agents:** may work only on isolated branches/worktrees and narrowly scoped tasks. Do not let two agents edit the same files or working tree concurrently.
- Before implementation, summarize the task, assumptions, expected files, data risks and verification plan. Ask for approval when scope, schema changes, dependencies or destructive actions are involved.
- After implementation, report: what changed, files changed, commands run, exact test results, known failures, risks and any steps the user must perform.

## 9. Definition of done

A change is not complete merely because it renders or the production build succeeds. It is complete only when:

1. It meets the agreed user workflow and acceptance criteria.
2. It reuses the canonical ALP data and service paths.
3. It does not duplicate or corrupt persisted records.
4. Typecheck and relevant tests pass, or remaining failures are explicitly explained and accepted by the product owner.
5. Relevant browser interactions and responsive states have been checked.
6. The diff is focused and reviewed; no unrelated user changes are included.
7. The agent provides an honest verification report and waits for approval before committing, merging or releasing.

## 10. Engineering and design standards

- Follow [Engineering Standards](docs/ENGINEERING_STANDARDS.md) for
  implementation quality, performance, testing and review decisions.
- Follow [Design System](docs/DESIGN_SYSTEM.md) for ALP's refined visual
  identity, themes, components, responsive behavior and accessibility.
- The guiding engineering priority is **balanced**: deliver useful
  improvements without compromising reliability or adding unjustified
  complexity.
- The guiding visual identity is **refined minimalism**: purposeful
  hierarchy, restrained styling and clear interaction.
- These documents extend this file; they do not override its product,
  architecture, data-integrity or Git-safety requirements.
- When documentation and implementation differ, inspect the current code
  and report the discrepancy instead of assuming either is correct.
